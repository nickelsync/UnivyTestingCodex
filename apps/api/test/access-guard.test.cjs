require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { env } = require('node:process');
const { URL } = require('node:url');
const { Controller, Get, Module, Req, HttpStatus } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const request = require('supertest');
const { AppModule } = require('../dist/app.module.js');
const { AccountStatus } = require('../dist/modules/auth/account-status.js');
const { AllowWithoutConsent, Public } = require('../dist/modules/auth/access-policy.js');
const { SupabaseIdentity } = require('../dist/modules/auth/supabase-identity.js');
const { ApiException } = require('../dist/common/http/api-exception-filter.js');
const { termsVersion, privacyVersion } = require('@univy/shared');

const acceptance = { termsVersion, privacyVersion, acceptDocuments: true, confirmAge: true };

class AccessFixture {
  feature(req) { return req.user; }
  consent(req) { return req.user; }
  publicInfo() { return { ok: true }; }
}

Controller('access-fixture')(AccessFixture);
const routes = AccessFixture.prototype;
for (const name of ['feature', 'consent', 'publicInfo']) {
  Get(name)(routes, name, Object.getOwnPropertyDescriptor(routes, name));
}
Req()(routes, 'feature', 0);
Req()(routes, 'consent', 0);
AllowWithoutConsent()(routes, 'consent', Object.getOwnPropertyDescriptor(routes, 'consent'));
Public()(routes, 'publicInfo', Object.getOwnPropertyDescriptor(routes, 'publicInfo'));

class AccessFixtureModule {}
Module({ imports: [AppModule], controllers: [AccessFixture] })(AccessFixtureModule);

const subject = 'b53dac51-eee1-475b-b0aa-76049544136e';
const testToken = 'fixture.user.token';

async function withApi(run, overrides = {}) {
  const app = await NestFactory.create(AccessFixtureModule, { logger: false });
  try {
    if (overrides.verify) app.get(SupabaseIdentity).verify = overrides.verify;
    if (overrides.find) app.get(AccountStatus).find = overrides.find;
    if (overrides.accept) app.get(AccountStatus).acceptConsent = overrides.accept;
    if (overrides.onboard) app.get(AccountStatus).submitOnboarding = overrides.onboard;
    await app.init();
    await run(request(app.getHttpServer()));
  } finally {
    await app.close();
  }
}

test('denies protected routes by default and allows only explicitly public routes without a token', async () => {
  await withApi(async (api) => {
    await api.get('/access-fixture/feature').expect(401);
    await api.get('/access-fixture/consent').expect(401);
    await api.get('/me/onboarding').expect(401);
    await api.get('/access-fixture/publicInfo').expect(200, { ok: true });
  });
});

test('missing Supabase settings return a generic 503 and identify the settings for the API log', async () => {
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = env;
  let identity;
  try {
    delete env.SUPABASE_URL;
    delete env.SUPABASE_PUBLISHABLE_KEY;
    identity = new SupabaseIdentity();
  } finally {
    if (SUPABASE_URL !== undefined) env.SUPABASE_URL = SUPABASE_URL;
    if (SUPABASE_PUBLISHABLE_KEY !== undefined) env.SUPABASE_PUBLISHABLE_KEY = SUPABASE_PUBLISHABLE_KEY;
  }
  await assert.rejects(() => identity.verify(testToken), {
    serverDiagnostic: 'Configure SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY for the API',
  });
  await withApi(async (api) => {
    await api.get('/me/consent').auth(testToken, { type: 'bearer' }).expect(503, {
      code: 'SERVICE_UNAVAILABLE',
      message: 'Service Unavailable',
    });
  }, { verify: identity.verify.bind(identity) });
});

test('onboarding requires consent and accepts only valid fields for the authenticated account', async () => {
  const submissions = [];
  const account = { profile: null, termsAcceptance: [] };
  await withApi(async (api) => {
    const post = (payload) => api.post('/me/onboarding').auth(testToken, { type: 'bearer' }).send(payload);
    const save = { intent: 'save', nickname: '  Mentor Univy  ', tag: 'mentor' };
    assert.equal((await post(save).expect(403)).body.code, 'CONSENT_REQUIRED');
    account.termsAcceptance = [{ acceptedAt: new Date() }];
    await post({ ...save, id: 'another-user' }).expect(400);
    await post({ ...save, tag: 'platform_admin' }).expect(400);
    await post({ ...save, nickname: ' ab ' }).expect(400);
    await post({ ...save, nickname: 'x'.repeat(31) }).expect(400);
    await post({ intent: 'skip' }).expect(204);
    await post(save).expect(204);
    account.profile = { suspendedAt: new Date() };
    assert.equal((await post(save).expect(403)).body.code, 'ACCOUNT_SUSPENDED');
  }, {
    async verify() { return { id: subject }; },
    async find() { return account; },
    async onboard(id, payload) { submissions.push({ id, payload }); },
  });
  assert.deepEqual(submissions, [
    { id: subject, payload: { intent: 'skip' } },
    { id: subject, payload: { intent: 'save', nickname: 'Mentor Univy', tag: 'mentor' } },
  ]);
});

test('consent requires both confirmations and the current document versions', async () => {
  let accepted = false;
  await withApi(async (api) => {
    const post = (payload) => api.post('/me/consent').auth(testToken, { type: 'bearer' }).send(payload);
    await api.post('/me/consent').send(acceptance).expect(401);
    await post({ ...acceptance, confirmAge: false }).expect(400);
    await post({ ...acceptance, acceptDocuments: false }).expect(400);
    await post({ ...acceptance, termsVersion: 'stale' }).expect(400);
    await post({ ...acceptance, userId: 'other' }).expect(400);
    assert.equal(accepted, false);
    await post(acceptance).expect(204);
    assert.equal(accepted, true);
  }, {
    async verify() { return { id: subject }; },
    async find() { return { profile: null, termsAcceptance: [] }; },
    async accept(id) {
      assert.equal(id, subject);
      accepted = true;
    },
  });
});

test('preserves the identity verifier denial and never checks another account', async () => {
  await withApi(async (api) => {
    const response = await api.get('/access-fixture/feature').auth(testToken, { type: 'bearer' }).expect(403);
    assert.equal(response.body.code, 'EMAIL_NOT_VERIFIED');
  }, {
    async verify() {
      throw new ApiException({ code: 'EMAIL_NOT_VERIFIED', message: 'Verify your email to continue' }, HttpStatus.FORBIDDEN);
    },
    async find() { assert.fail('An unverified identity reached the database'); },
  });
});

test('requires stored consent and rejects suspension even on a consent-exempt handler', async () => {
  let account = { profile: null, termsAcceptance: [] };
  await withApi(async (api) => {
    const feature = () => api.get('/access-fixture/feature?userId=other').auth(testToken, { type: 'bearer' });
    const consent = () => api.get('/access-fixture/consent').auth(testToken, { type: 'bearer' });
    assert.equal((await feature().expect(403)).body.code, 'CONSENT_REQUIRED');
    await consent().expect(200, { id: subject });
    account.termsAcceptance = [{ acceptedAt: new Date() }];
    await feature().expect(200, { id: subject });
    account.profile = { suspendedAt: new Date() };
    assert.equal((await feature().expect(403)).body.code, 'ACCOUNT_SUSPENDED');
    assert.equal((await consent().expect(403)).body.code, 'ACCOUNT_SUSPENDED');
    account = null;
    await feature().expect(401);
  }, {
    async verify() { return { id: subject }; },
    async find(id) {
      assert.equal(id, subject);
      return account;
    },
  });
});

if (env.UNIVY_LOCAL_AUTH_TEST === '1') {
  const { createClient } = require('@supabase/supabase-js');
  const { PrismaPg } = require('@prisma/adapter-pg');
  const { PrismaClient } = require('../dist/generated/prisma/client.js');

  test('checks a real access token and observes consent and suspension changes on the next request', async () => {
    const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key, SUPABASE_SECRET_KEY: secret, DATABASE_URL: database } = env;
    assert.equal(url, 'http://127.0.0.1:54321');
    const target = new URL(database);
    assert.equal(target.hostname, '127.0.0.1');
    assert.equal(target.port, '54322');
    assert.equal(target.pathname, '/postgres');
    const options = { auth: { persistSession: false, autoRefreshToken: false } };
    const admin = createClient(url, secret, options);
    const publicClient = createClient(url, key, options);
    const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: database }) });
    const email = `api-auth-${randomUUID()}@example.com`;
    const password = randomUUID();
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    assert.ok(created.data.user, 'Supabase created the local test user');
    const userId = created.data.user.id;
    try {
      const { data } = await publicClient.auth.signInWithPassword({ email, password });
      assert.ok(data.session, 'Supabase issued a normal user access token');
      await withApi(async (api) => {
        const feature = () => api.get('/access-fixture/feature').auth(data.session.access_token, { type: 'bearer' });
        assert.equal((await feature().expect(403)).body.code, 'CONSENT_REQUIRED');
        await prisma.termsAcceptance.create({ data: { userId, termsVersion: 'old', privacyVersion: 'old', ageConfirmed: true } });
        assert.equal((await feature().expect(403)).body.code, 'CONSENT_REQUIRED');
        const post = () => api.post('/me/consent').auth(data.session.access_token, { type: 'bearer' }).send(acceptance);
        await post().expect(204);
        const where = { userId_termsVersion_privacyVersion: { userId, termsVersion, privacyVersion } };
        const saved = await prisma.termsAcceptance.findUniqueOrThrow({ where });
        assert.equal(saved.ageConfirmed, true);
        await post().expect(204);
        const repeated = await prisma.termsAcceptance.findUniqueOrThrow({ where });
        assert.deepEqual(repeated.acceptedAt, saved.acceptedAt);
        await feature().expect(200, { id: userId });
        const status = () => api.get('/me/onboarding').auth(data.session.access_token, { type: 'bearer' });
        const onboard = (payload) => api.post('/me/onboarding').auth(data.session.access_token, { type: 'bearer' }).send(payload);
        await status().expect(200, { status: 'new' });
        await onboard({ intent: 'skip' }).expect(204);
        await status().expect(200, { status: 'skipped' });
        await onboard({ intent: 'save', nickname: 'Local Mentor', tag: 'mentor' }).expect(204);
        await onboard({ intent: 'skip' }).expect(204);
        await onboard({ intent: 'save', nickname: 'Other name', tag: 'student' }).expect(204);
        await status().expect(200, { status: 'complete' });
        const profile = await prisma.profile.findUniqueOrThrow({ where: { id: userId } });
        assert.equal(profile.nickname, 'Local Mentor');
        assert.equal(profile.tag, 'mentor');
        await prisma.profile.update({ where: { id: userId }, data: { suspendedAt: new Date() } });
        assert.equal((await feature().expect(403)).body.code, 'ACCOUNT_SUSPENDED');
        assert.equal((await post().expect(403)).body.code, 'ACCOUNT_SUSPENDED');
      });
    } finally {
      await prisma.$disconnect();
      const removed = await admin.auth.admin.deleteUser(userId);
      assert.equal(removed.error, null, 'Supabase removed the local test user');
    }
  }, 20_000);
}
