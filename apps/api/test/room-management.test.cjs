require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { env } = require('node:process');
const { URL } = require('node:url');
const { NestFactory } = require('@nestjs/core');
const { createClient } = require('@supabase/supabase-js');
const request = require('supertest');
const { privacyVersion, termsVersion } = require('@univy/shared');
const { AppModule } = require('../dist/app.module.js');
const { Database } = require('../dist/common/database.js');

const localTest = env.UNIVY_LOCAL_AUTH_TEST === '1' ? test : test.skip;

localTest('enforces room permissions and records successful management changes atomically', async () => {
  assert.equal(env.SUPABASE_URL, 'http://127.0.0.1:54321');
  assert.equal(new URL(env.DATABASE_URL).host, '127.0.0.1:54322');
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const authAdmin = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, options);
  const userIds = [];
  const roomIds = [];
  const app = await NestFactory.create(AppModule, { logger: false });
  const db = app.get(Database).client;
  try {
    await app.init();
    const http = request(app.getHttpServer());
    const api = (user, method, path) => http[method](path).auth(user.token, { type: 'bearer' });
    async function account() {
      const email = `room-management-${randomUUID()}@example.com`;
      const password = randomUUID();
      const { data: { user }, error } = await authAdmin.auth.admin.createUser({ email, password, email_confirm: true });
      assert.equal(error, null);
      userIds.push(user.id);
      const client = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, options);
      const { data: { session } } = await client.auth.signInWithPassword({ email, password });
      assert.ok(session);
      const actor = { id: user.id, token: session.access_token };
      await api(actor, 'post', '/me/consent').send({
        termsVersion, privacyVersion, acceptDocuments: true, confirmAge: true,
      }).expect(204);
      return actor;
    }

    const [owner, admin, mentor, moderator, member, outsider] = await Promise.all(Array.from({ length: 6 }, account));
    async function room(members) {
      const created = await db.room.create({ data: {
        name: 'Room management QA', category: 'Study', level: 'beginner', visibility: 'private',
        members: { create: members },
        channels: { create: { name: 'general' } },
      }, include: { channels: true } });
      roomIds.push(created.id);
      return created;
    }
    const main = await room([
      { userId: owner.id, role: 'owner' }, { userId: admin.id, role: 'admin' }, { userId: mentor.id, role: 'mentor' },
      { userId: moderator.id, role: 'moderator' }, { userId: member.id, role: 'member' },
    ]);
    const other = await room([{ userId: owner.id, role: 'owner' }]);
    const path = `/rooms/${main.id}`;
    const members = `${path}/members`;
    const channels = `${path}/channels`;
    const role = (actor, target, role) => api(actor, 'patch', `${members}/${target.id}/role`).send({ role });
    const transfer = (actor, target) => api(actor, 'post', `${path}/ownership`).send({ userId: target.id });
    const remove = (actor, target) => api(actor, 'delete', `${members}/${target.id}`);

    await api(outsider, 'get', members).expect(404);
    await api(outsider, 'get', channels).expect(404);
    const { body: first } = await api(member, 'get', members).query({ limit: 1 }).expect(200).expect('Cache-Control', 'no-store');
    assert.equal(first.nextCursor, first.items[0].userId);
    const { body: rest } = await api(member, 'get', members).query({ cursor: first.nextCursor }).expect(200);
    assert.deepEqual([first.items[0], ...rest.items].map((row) => row.userId), [owner, admin, mentor, moderator, member].map((user) => user.id).sort());
    await db.userBlock.create({ data: { blockerId: mentor.id, blockedId: moderator.id } });
    const { body: filtered } = await api(moderator, 'get', members).expect(200);
    assert.equal(filtered.items.some((row) => row.userId === mentor.id), false);

    await role(moderator, member, 'mentor').expect(403);
    await role(admin, owner, 'member').expect(403);
    await role(admin, member, 'admin').expect(403);
    await role(owner, member, 'owner').expect(400);
    await role(admin, member, 'mentor').expect(200, { userId: member.id, role: 'mentor' });
    await role(admin, member, 'mentor').expect(200);
    await remove(moderator, owner).expect(403);

    const general = main.channels[0].id;
    await api(moderator, 'post', channels).send({ name: 'practice' }).expect(403);
    await api(mentor, 'post', channels).send({ name: '   ' }).expect(400);
    await api(mentor, 'delete', `${channels}/${general}`).expect(409);
    await api(mentor, 'patch', `${channels}/${general}`).send({ name: 'start' }).expect(409);
    await api(owner, 'delete', `${channels}/${other.channels[0].id}`).expect(404);
    const { body: channel } = await api(mentor, 'post', channels).send({ name: ' study ' }).expect(201);
    assert.equal(channel.name, 'study');
    await api(mentor, 'post', channels).send({ name: 'study' }).expect(409);
    const channelPath = `${channels}/${channel.id}`;
    await api(mentor, 'patch', channelPath).send({ name: 'library' }).expect(200, { id: channel.id, name: 'library' });
    await api(mentor, 'delete', channelPath).expect(204);
    await api(member, 'get', channels).expect(200, { items: [{ id: general, name: 'general' }], nextCursor: null });

    await transfer(admin, member).expect(403);
    await transfer(owner, outsider).expect(404);
    const candidates = [member, mentor];
    const attempts = await Promise.all(candidates.map((candidate) => transfer(owner, candidate)));
    assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 403]);
    const winner = candidates[attempts.findIndex(({ status }) => status === 200)];
    const ownerRows = await db.roomMember.findMany({ where: { roomId: main.id, role: 'owner' } });
    assert.deepEqual(ownerRows.map(({ userId }) => userId), [winner.id]);
    assert.equal((await db.roomMember.findUniqueOrThrow({
      where: { roomId_userId: { roomId: main.id, userId: owner.id } },
    })).role, 'admin');
    await api(winner, 'delete', `${members}/me`).expect(409);
    await api(owner, 'delete', `${members}/me`).expect(204);
    await remove(moderator, admin).expect(204);
    await api(admin, 'get', channels).expect(404);

    const audit = await db.roomAuditLog.findMany({ where: { roomId: main.id } });
    assert.deepEqual(audit.map(({ action }) => action).sort(), [
      'channel_created', 'channel_deleted', 'channel_renamed',
      'member_removed', 'member_role_changed', 'ownership_transferred',
    ]);
    assert.ok(audit.filter(({ action }) => action.startsWith('channel_')).every(({ channelId }) => channelId === channel.id));
    const transferEvent = audit.find(({ action }) => action === 'ownership_transferred');
    assert.equal(transferEvent.actorId, owner.id);
    assert.equal(transferEvent.targetUserId, winner.id);
    assert.equal(transferEvent.newRole, 'owner');
  } finally {
    try {
      if (roomIds.length) await db.room.deleteMany({ where: { id: { in: roomIds } } });
    } finally {
      await app.close();
      await Promise.all(userIds.map((id) => authAdmin.auth.admin.deleteUser(id)));
    }
  }
}, 30_000);
