require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { env } = require('node:process');
const { URL } = require('node:url');
const { NestFactory } = require('@nestjs/core');
const request = require('supertest');
const { privacyVersion, termsVersion } = require('@univy/shared');
const { AppModule } = require('../dist/app.module.js');
const { Database } = require('../dist/common/database.js');
const { AccountStatus } = require('../dist/modules/auth/account-status.js');
const { SupabaseIdentity } = require('../dist/modules/auth/supabase-identity.js');
const { SafetyService } = require('../dist/modules/safety/safety-service.js');

test('authenticates safety routes and accepts only validated user reports', async () => {
  const reporterId = randomUUID();
  const targetId = randomUUID();
  const details = { targetKind: 'user', targetId, reason: 'Harassment' };
  const app = await NestFactory.create(AppModule, { logger: false });
  try {
    let hasConsent = false;
    let suspendedAt = null;
    app.get(SupabaseIdentity).verify = async () => ({ id: reporterId });
    app.get(AccountStatus).find = async () => ({ profile: { suspendedAt }, termsAcceptance: hasConsent ? [{}] : [] });
    app.get(SafetyService).report = async (actorId, submission) => {
      assert.equal(actorId, reporterId);
      assert.deepEqual(submission, details);
      return { reportId: targetId };
    };
    await app.init();
    const api = request(app.getHttpServer());
    const auth = (method, path) => api[method](path).auth('fixture.user.token', { type: 'bearer' });

    await api.get('/matches').expect(401);
    await api.get('/blocks').expect(401);
    await auth('delete', `/matches/${targetId}`).expect(403);
    await auth('post', '/blocks').send({ userId: targetId }).expect(403);
    await auth('delete', `/blocks/${targetId}`).expect(403);
    await auth('post', '/reports').send(details).expect(403);
    hasConsent = true;
    suspendedAt = new Date();
    await auth('post', '/reports').send(details).expect(403)
      .expect(({ body }) => assert.equal(body.code, 'ACCOUNT_SUSPENDED'));
    suspendedAt = null;
    await auth('get', '/matches').query({ limit: '101' }).expect(400);
    await auth('get', '/blocks').query({ cursor: 'invalid' }).expect(400);
    await auth('delete', '/matches/invalid').expect(400);
    await auth('delete', '/blocks/invalid').expect(400);
    await auth('post', '/blocks').send({ userId: 'invalid' }).expect(400);
    await auth('post', '/reports').send({ ...details, targetKind: 'direct_message' }).expect(400);
    await auth('post', '/reports').send({ ...details, messageSnapshot: 'Untrusted content' }).expect(400);
    await auth('post', '/reports').send({ ...details, reason: '  ' }).expect(400);
    await auth('post', '/reports').send({ ...details, reason: 'x'.repeat(1001) }).expect(400);
    await auth('post', '/reports').send({ ...details, targetId: targetId.toUpperCase(), reason: ' Harassment ' })
      .expect(200, { reportId: targetId });
  } finally {
    await app.close();
  }
});

if (env.UNIVY_LOCAL_AUTH_TEST === '1') {
  const { createClient } = require('@supabase/supabase-js');

  test('ends matches, hides blocked pairs both ways and saves only authorized user reports', async () => {
    const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key, SUPABASE_SECRET_KEY: secret, DATABASE_URL: database } = env;
    assert.equal(url, 'http://127.0.0.1:54321');
    assert.equal(new URL(database).host, '127.0.0.1:54322');
    const options = { auth: { persistSession: false, autoRefreshToken: false } };
    const admin = createClient(url, secret, options);
    const publicClient = createClient(url, key, options);
    const ids = [];
    const app = await NestFactory.create(AppModule, { logger: false });
    try {
      await app.init();
      const db = app.get(Database).client;
      const api = request(app.getHttpServer());
      const auth = (user, method, path) => api[method](path).auth(user.token, { type: 'bearer' });
      const swipe = (user, target) => auth(user, 'post', '/swipes').send({ targetId: target.id, decision: 'like' });
      const block = (user, target) => auth(user, 'post', '/blocks').send({ userId: target.id });
      const unblock = (user, target) => auth(user, 'delete', `/blocks/${target.id}`);
      const profile = (user, target) => auth(user, 'get', `/users/${target.id}`);
      const report = (user, target) => auth(user, 'post', '/reports').send({
        targetKind: 'user', targetId: target.id, reason: 'Inappropriate contact',
      });

      async function seesCandidate(user, target) {
        let cursor;
        do {
          const query = cursor ? { cursor, limit: 100 } : { limit: 100 };
          const { body } = await auth(user, 'get', '/discovery/people').query(query).expect(200);
          if (body.items.some(({ id }) => id === target.id)) return true;
          assert.ok(!body.nextCursor || !cursor || body.nextCursor > cursor, 'candidate pagination advances');
          cursor = body.nextCursor;
        } while (cursor);
        return false;
      }

      async function account(nickname, discoverable = true) {
        const email = `safety-${randomUUID()}@example.com`;
        const password = randomUUID();
        const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
        const id = created.data.user?.id;
        assert.ok(id, 'created temporary account');
        ids.push(id);
        await db.profile.create({ data: { id, nickname } });
        await db.userPreferences.create({ data: { userId: id, discoverable } });
        const { data } = await publicClient.auth.signInWithPassword({ email, password });
        assert.ok(data.session, 'signed in as temporary account');
        const user = { id, nickname, token: data.session.access_token };
        await auth(user, 'post', '/me/consent').send({
          termsVersion, privacyVersion, acceptDocuments: true, confirmAge: true,
        }).expect(204);
        return user;
      }

      const actor = await account('Safety actor');
      const partner = await account('Safety partner');
      const third = await account('Safety third');
      const hidden = await account('Hidden account', false);
      const empty = { items: [], nextCursor: null };

      await block(actor, actor).expect(400);
      await report(actor, actor).expect(400);
      await block(actor, hidden).expect(404);
      await report(actor, hidden).expect(404);
      await report(actor, { id: randomUUID() }).expect(404);

      await swipe(actor, partner).expect(200, { matchId: null });
      const { body: { matchId } } = await swipe(partner, actor).expect(200);
      await auth(actor, 'get', '/matches').expect(200, {
        items: [{ id: matchId, userId: partner.id, nickname: partner.nickname }], nextCursor: null,
      });
      await auth(third, 'get', '/matches').expect(200, empty);
      await auth(third, 'delete', `/matches/${matchId}`).expect(404);
      await auth(actor, 'delete', `/matches/${matchId}`).expect(204);
      const ended = await db.match.findUniqueOrThrow({ where: { id: matchId } });
      assert.ok(ended.endedAt, 'preserved the ended match');
      await auth(partner, 'delete', `/matches/${matchId}`).expect(204);
      assert.deepEqual((await db.match.findUniqueOrThrow({ where: { id: matchId } })).endedAt, ended.endedAt);
      await auth(actor, 'get', '/matches').expect(200, empty);
      await auth(partner, 'get', '/matches').expect(200, empty);
      await swipe(actor, partner).expect(200, { matchId: null });

      await swipe(actor, third).expect(200, { matchId: null });
      const { body: { matchId: blockedMatchId } } = await swipe(third, actor).expect(200);
      await block(actor, third).expect(204);
      await block(actor, third).expect(204);
      assert.ok((await db.match.findUniqueOrThrow({ where: { id: blockedMatchId } })).endedAt);
      await auth(actor, 'get', '/matches').expect(200, empty);
      await auth(actor, 'get', '/blocks').expect(200, {
        items: [{ userId: third.id, nickname: third.nickname }], nextCursor: null,
      });
      await auth(third, 'get', '/blocks').expect(200, empty);
      await unblock(third, actor).expect(204);
      await profile(actor, third).expect(404);
      await profile(third, actor).expect(404);
      await swipe(third, actor).expect(404);

      await Promise.all([report(actor, third).expect(200), report(actor, third).expect(200)]).then(([first, retry]) => {
        assert.equal(retry.body.reportId, first.body.reportId);
      });
      const reports = await db.report.findMany({ where: { reporterId: actor.id } });
      assert.equal(reports.length, 1);
      assert.equal(reports[0].targetId, third.id);
      assert.equal(reports[0].targetKind, 'user');
      assert.equal(reports[0].messageSnapshot, null);

      await block(third, actor).expect(204);
      await unblock(actor, third).expect(204);
      await profile(actor, third).expect(404);
      await unblock(third, actor).expect(204);
      await profile(actor, third).expect(200);
      await swipe(actor, third).expect(200, { matchId: null });

      // These users have not swiped on each other. A block is the only reason to omit either candidate.
      assert.equal(await seesCandidate(partner, third), true);
      assert.equal(await seesCandidate(third, partner), true);
      await block(partner, third).expect(204);
      assert.equal(await seesCandidate(partner, third), false);
      assert.equal(await seesCandidate(third, partner), false);
      await profile(partner, third).expect(404);
      await profile(third, partner).expect(404);
      await unblock(partner, third).expect(204);
      assert.equal(await seesCandidate(partner, third), true);
      assert.equal(await seesCandidate(third, partner), true);

      // The pair has no match yet. Either operation may win, but a block always leaves it inactive.
      await swipe(partner, third).expect(200, { matchId: null });
      const [reciprocal] = await Promise.all([swipe(third, partner), block(partner, third).expect(204)]);
      assert.ok([200, 404].includes(reciprocal.status));
      const [userLow, userHigh] = [partner.id, third.id].sort();
      assert.equal(await db.match.count({ where: { userLow, userHigh, endedAt: null } }), 0);
      await auth(partner, 'get', '/matches').expect(200, empty);
      await auth(third, 'get', '/matches').expect(200, empty);
      await swipe(third, partner).expect(404);
    } finally {
      if (ids.length) await app.get(Database).client.report.deleteMany({ where: { reporterId: { in: ids } } });
      await app.close();
      await Promise.all(ids.map((id) => admin.auth.admin.deleteUser(id)));
    }
  }, 15_000);
}
