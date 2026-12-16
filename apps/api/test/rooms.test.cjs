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
const { RoomsService } = require('../dist/modules/rooms/rooms-service.js');

const roomFields = { category: 'Study', level: 'beginner', visibility: 'private' };

test('validates room creation input before forwarding the authenticated creator', async () => {
  const actorId = randomUUID();
  const app = await NestFactory.create(AppModule, { logger: false });
  try {
    app.get(SupabaseIdentity).verify = async () => ({ id: actorId });
    app.get(AccountStatus).find = async () => ({ profile: null, termsAcceptance: [{}] });
    app.get(RoomsService).create = async (id, input) => ({ actorId: id, input });
    await app.init();
    const api = request(app.getHttpServer());
    const create = (body) => api.post('/rooms').auth('fixture.user.token', { type: 'bearer' }).send(body);
    const valid = { ...roomFields, name: 'Study group' };
    await api.post('/rooms').send(valid).expect(401);
    for (const invalid of [
      { name: '  ' }, { category: '' }, { name: 'room\0name' }, { tags: ['  '] }, { level: 'expert' },
      { visibility: 'hidden' }, { capacity: 0 }, { capacity: 201 }, { capacity: 1.5 },
      { ownerId: randomUUID() }, { role: 'owner' }, { channels: [] },
    ]) await create({ ...valid, ...invalid }).expect(400);
    await create({ ...valid, name: ' Study group ' }).expect(201, { actorId, input: { ...valid, tags: [], capacity: 50 } });
  } finally {
    await app.close();
  }
});

if (env.UNIVY_LOCAL_AUTH_TEST === '1') {
  const { createClient } = require('@supabase/supabase-js');

  test('creates a room with one Owner and general only for an active Mentor with consent', async () => {
    const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key, SUPABASE_SECRET_KEY: secret, DATABASE_URL: database } = env;
    assert.equal(url, 'http://127.0.0.1:54321');
    assert.equal(new URL(database).host, '127.0.0.1:54322');
    const options = { auth: { persistSession: false, autoRefreshToken: false } };
    const admin = createClient(url, secret, options);
    const publicClient = createClient(url, key, options);
    const email = `room-${randomUUID()}@example.com`;
    const password = randomUUID();
    const name = `Test room ${randomUUID()}`;
    const app = await NestFactory.create(AppModule, { logger: false });
    let userId;
    try {
      await app.init();
      const db = app.get(Database).client;
      const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      userId = created.data.user?.id;
      assert.ok(userId, 'created temporary room creator');
      const { data } = await publicClient.auth.signInWithPassword({ email, password });
      assert.ok(data.session, 'signed in as temporary room creator');
      const api = request(app.getHttpServer());
      const auth = (method, path) => api[method](path).auth(data.session.access_token, { type: 'bearer' });
      const input = { ...roomFields, name, description: 'Practice SQL', tags: ['SQL'], capacity: 200 };
      const create = () => auth('post', '/rooms').send(input);
      const count = () => db.room.count({ where: { name } });
      await create().expect(403).expect(({ body }) => assert.equal(body.code, 'CONSENT_REQUIRED'));
      await auth('post', '/me/consent').send({ termsVersion, privacyVersion, acceptDocuments: true, confirmAge: true }).expect(204);
      await create().expect(403).expect(({ body }) => assert.equal(body.code, 'MENTOR_REQUIRED'));
      await auth('patch', '/me').send({ tag: 'student' }).expect(200);
      await create().expect(403).expect(({ body }) => assert.equal(body.code, 'MENTOR_REQUIRED'));
      await auth('patch', '/me').send({ tag: 'mentor' }).expect(200);
      await db.profile.update({ where: { id: userId }, data: { suspendedAt: new Date() } });
      await create().expect(403).expect(({ body }) => assert.equal(body.code, 'ACCOUNT_SUSPENDED'));
      assert.equal(await count(), 0);
      await db.profile.update({ where: { id: userId }, data: { suspendedAt: null } });
      const { body } = await create().expect(201);
      const { id, members, channels, ...details } = body;
      assert.deepEqual(details, input);
      assert.deepEqual(members, [{ userId, role: 'owner' }]);
      assert.equal(channels.length, 1);
      assert.equal(channels[0].name, 'general');
      assert.deepEqual(await db.room.findUniqueOrThrow({
        where: { id }, select: { members: { select: { userId: true, role: true } }, channels: { select: { id: true, name: true } } },
      }), { members, channels });
      assert.equal(await count(), 1);
    } finally {
      if (userId) {
        await app.get(Database).client.room.deleteMany({ where: { name } });
        await admin.auth.admin.deleteUser(userId);
      }
      await app.close();
    }
  }, 15_000);
}
