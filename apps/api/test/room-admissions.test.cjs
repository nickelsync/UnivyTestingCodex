require('reflect-metadata');
const assert = require('node:assert/strict');
const { createHash, randomBytes, randomUUID } = require('node:crypto');
const { env } = require('node:process');
const { setTimeout: delay } = require('node:timers/promises');
const { URL } = require('node:url');
const { NestFactory } = require('@nestjs/core');
const request = require('supertest');
const { privacyVersion, termsVersion } = require('@univy/shared');
const { AppModule } = require('../dist/app.module.js');
const { Database } = require('../dist/common/database.js');
const { AccountStatus } = require('../dist/modules/auth/account-status.js');
const { SupabaseIdentity } = require('../dist/modules/auth/supabase-identity.js');
const { RoomAdmissionsService } = require('../dist/modules/rooms/room-admissions-service.js');

async function raceRoomAdmissions(db, roomId, first, second) {
  let requests;
  // A fixture transaction holds the room until both HTTP requests are queued behind it.
  const overlapped = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM public.rooms WHERE id = ${roomId}::uuid FOR UPDATE`;
    requests = Promise.allSettled([first, second]);
    const deadline = Date.now() + 2500;
    while (Date.now() < deadline) {
      // A row-lock waiter can be queued behind another waiter instead of directly behind the holder.
      const [{ waiting }] = await tx.$queryRaw`
        WITH RECURSIVE queue(pid) AS (
          SELECT pg_backend_pid()
          UNION
          SELECT waiting.pid
          FROM (SELECT DISTINCT pid FROM pg_locks WHERE NOT granted AND pid IS NOT NULL) AS waiting
          JOIN queue ON queue.pid = ANY(pg_blocking_pids(waiting.pid))
        )
        SELECT (count(*) - 1)::int AS waiting FROM queue
      `;
      if (waiting >= 2) return true;
      await delay(20);
    }
    return false;
  });
  const outcomes = await requests;
  const responses = outcomes.map((outcome) => {
    if (outcome.status === 'rejected') throw outcome.reason;
    return outcome.value;
  });
  assert.ok(overlapped, 'both admission requests waited for the same room');
  assert.deepEqual(responses.map(({ status }) => status).sort(), [200, 409]);
  assert.equal(responses.find(({ status }) => status === 409).body.code, 'ROOM_FULL');
  return responses;
}

test('validates join, approval, and room-role checks through the API', async () => {
  const roomId = randomUUID();
  const userId = randomUUID();
  const inviteId = randomUUID();
  const code = randomBytes(16).toString('base64url');
  const app = await NestFactory.create(AppModule, { logger: false });
  try {
    app.get(SupabaseIdentity).verify = async () => ({ id: userId });
    const accounts = app.get(AccountStatus);
    accounts.find = async () => ({ profile: null, termsAcceptance: [{}] });
    const admissions = app.get(RoomAdmissionsService);
    admissions.join = async (roomId, userId, input) => ({ roomId, userId, input });
    const emptyPage = { items: [], nextCursor: null };
    let codeReads = 0;
    admissions.codes = async () => {
      codeReads += 1;
      return emptyPage;
    };
    let role = 'owner';
    let membershipReads = 0;
    const findMembership = async ({ where: { roomId_userId: key } }) => {
      membershipReads += 1;
      return key.roomId === roomId && key.userId === userId ? { role } : null;
    };
    Object.defineProperty(app.get(Database), 'client', { value: { roomMember: { findUnique: findMembership } } });
    await app.init();
    const api = request(app.getHttpServer());
    const auth = (method, path) => api[method](path).auth('fixture.user.token', { type: 'bearer' });
    const join = () => auth('post', `/rooms/${roomId}/join`);
    await api.post(`/rooms/${roomId}/join`).expect(401);
    await auth('post', '/rooms/invalid/join').send({}).expect(400);
    await join().send({ code, inviteId }).expect(400);
    await join().send({ code: 'short' }).expect(400);
    await join().send({ inviteId: 'invalid' }).expect(400);
    await join().send({ userId: randomUUID() }).expect(400);
    await join().expect(200, { roomId, userId, input: {} });
    await join().send({ code }).expect(200, { roomId, userId, input: { code } });
    await auth('patch', `/rooms/${roomId}/join-requests/${inviteId}`).send({ decision: 'pending' }).expect(400);
    await auth('get', `/rooms/${roomId}/codes?limit=101`).expect(400);
    assert.equal(codeReads, 0);

    const codes = `/rooms/${roomId}/codes`;
    membershipReads = 0;
    await api.get(codes).expect(401);
    await auth('get', '/rooms/invalid/codes').expect(400);
    assert.equal(membershipReads, 0);
    await auth('get', `/rooms/${randomUUID()}/codes`).expect(404);
    for (role of ['mentor', 'member']) {
      await auth('get', codes).expect(403).expect(({ body }) => assert.equal(body.code, 'ROOM_PERMISSION_DENIED'));
    }
    assert.equal(codeReads, 0);

    for (role of ['owner', 'admin', 'moderator']) await auth('get', codes).expect(200, emptyPage);
    assert.equal(codeReads, 3);
    membershipReads = 0;
    accounts.find = async () => ({ profile: { suspendedAt: new Date() }, termsAcceptance: [{}] });
    await auth('get', codes).expect(403).expect(({ body }) => assert.equal(body.code, 'ACCOUNT_SUSPENDED'));
    accounts.find = async () => ({ profile: null, termsAcceptance: [] });
    await auth('get', codes).expect(403).expect(({ body }) => assert.equal(body.code, 'CONSENT_REQUIRED'));
    assert.equal(membershipReads, 0);
  } finally {
    await app.close();
  }
});

if (env.UNIVY_LOCAL_AUTH_TEST === '1') {
  const { createClient } = require('@supabase/supabase-js');

  test('locks the last seat and handles private codes, invitations and approvals on local Supabase', async () => {
    const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key, SUPABASE_SECRET_KEY: secret, DATABASE_URL: database } = env;
    assert.equal(url, 'http://127.0.0.1:54321');
    assert.equal(new URL(database).host, '127.0.0.1:54322');
    const options = { auth: { persistSession: false, autoRefreshToken: false } };
    const admin = createClient(url, secret, options);
    const publicClient = createClient(url, key, options);
    const userIds = [];
    const roomIds = [];
    const app = await NestFactory.create(AppModule, { logger: false });
    try {
      await app.init();
      const db = app.get(Database).client;
      const api = request(app.getHttpServer());
      const auth = (user, method, path) => api[method](path).auth(user.token, { type: 'bearer' });
      const join = (roomId, user, input = {}) => auth(user, 'post', `/rooms/${roomId}/join`).send(input);
      const leave = (roomId, user) => auth(user, 'delete', `/rooms/${roomId}/members/me`);
      const category = `Study ${randomUUID()}`;
      const search = (query) => auth(first, 'get', '/search/rooms').query(query);
      const lookup = (code) => auth(first, 'post', '/search/rooms/code').send({ code });

      async function account() {
        const email = `admission-${randomUUID()}@example.com`;
        const password = randomUUID();
        const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
        const id = created.data.user?.id;
        assert.ok(id, 'created temporary account');
        userIds.push(id);
        const { data } = await publicClient.auth.signInWithPassword({ email, password });
        assert.ok(data.session, 'signed in as temporary account');
        const user = { id, token: data.session.access_token };
        await auth(user, 'post', '/me/consent').send({
          termsVersion, privacyVersion, acceptDocuments: true, confirmAge: true,
        }).expect(204);
        return user;
      }

      async function room(owner, visibility, capacity, staff = []) {
        const { id } = await db.room.create({ data: {
          name: 'Admissions test room', category, tags: ['SQL'], level: 'beginner', visibility, capacity,
          members: { create: [{ userId: owner.id, role: 'owner' }, ...staff] },
        }, select: { id: true } });
        roomIds.push(id);
        return id;
      }

      const owner = await account();
      const moderator = await account();
      const mentor = await account();
      const first = await account();
      const second = await account();

      const openRoom = await room(owner, 'public', 2);
      const [firstResult] = await raceRoomAdmissions(db, openRoom, join(openRoom, first), join(openRoom, second));
      const winner = firstResult.ok ? first : second;
      const runnerUp = firstResult.ok ? second : first;
      assert.equal(await db.roomMember.count({ where: { roomId: openRoom } }), 2);
      const { body: eligibleRooms } = await auth(runnerUp, 'get', '/discovery/rooms?limit=100').expect(200);
      assert.ok(eligibleRooms.items.some(({ id }) => id === openRoom));
      const { body: joinedRooms } = await auth(winner, 'get', '/discovery/rooms?limit=100').expect(200);
      assert.ok(!joinedRooms.items.some(({ id }) => id === openRoom));
      await join(openRoom, winner).expect(200, { roomId: openRoom, userId: winner.id, role: 'member' });
      await leave(openRoom, owner).expect(409).expect(({ body }) => assert.equal(body.code, 'ROOM_OWNERSHIP_TRANSFER_REQUIRED'));
      await leave(openRoom, winner).expect(204);
      await leave(openRoom, winner).expect(204);
      await join(openRoom, runnerUp).expect(200);

      const privateRoom = await room(owner, 'private', 5, [
        { userId: moderator.id, role: 'moderator' }, { userId: mentor.id, role: 'mentor' },
      ]);
      const otherRoom = await room(owner, 'private', 1);
      const anotherPublic = await room(owner, 'public', 2);
      const [firstPublic, secondPublic] = [openRoom, anotherPublic].sort();
      const filters = { q: 'ADMISSIONS', category, tag: 'SQL', level: 'beginner', limit: 1 };
      const { body: searchPage } = await search(filters).expect(200).expect('Cache-Control', 'no-store');
      assert.deepEqual(searchPage.items.map(({ id }) => id), [firstPublic]);
      assert.equal(searchPage.nextCursor, firstPublic);
      const { body: nextSearch } = await search({ ...filters, cursor: searchPage.nextCursor }).expect(200);
      assert.deepEqual(nextSearch.items.map(({ id }) => id), [secondPublic]);
      assert.equal(nextSearch.nextCursor, null);
      await search({ ...filters, level: 'advanced' }).expect(200, { items: [], nextCursor: null });
      await search({ ...filters, tag: 'Other' }).expect(200, { items: [], nextCursor: null });
      const { body: ownerSearch } = await auth(owner, 'get', '/search/rooms').query({ category }).expect(200);
      assert.deepEqual(ownerSearch.items.map(({ id }) => id), [firstPublic, secondPublic]);
      const codesPath = `/rooms/${privateRoom}/codes`;
      const invitesPath = `/rooms/${privateRoom}/invitations`;
      const requestsPath = `/rooms/${privateRoom}/join-requests`;
      const denied = await join(privateRoom, first).expect(404);
      await auth(first, 'get', `/rooms/${privateRoom}/detail`).expect(404, denied.body);
      await auth(first, 'get', `/rooms/${randomUUID()}/detail`).expect(404, denied.body);
      const { body: listing } = await auth(first, 'get', '/rooms?limit=100').expect(200);
      assert.ok(!listing.items.some(({ id }) => id === privateRoom));
      const { body: ownerCandidates } = await auth(owner, 'get', '/discovery/rooms?limit=100').expect(200);
      assert.ok(ownerCandidates.items.every(({ visibility, role }) => visibility === 'public' && role === null));
      const { body: owned } = await auth(owner, 'get', `/rooms/${privateRoom}/detail`).expect(200);
      assert.equal(owned.role, 'owner');
      assert.equal(owned.canManageAdmissions, true);
      await join(randomUUID(), first).expect(404, denied.body);
      await auth(first, 'get', codesPath).expect(404);
      await auth(mentor, 'post', codesPath).send({}).expect(403);
      await auth(moderator, 'post', codesPath).send({ expiresAt: new Date(0).toISOString() }).expect(400);
      const { body: issued } = await auth(moderator, 'post', codesPath).send({}).expect(201);
      const expectedHash = createHash('sha256').update(issued.code).digest('hex');
      assert.equal((await db.roomInviteCode.findUniqueOrThrow({ where: { id: issued.id } })).codeHash, expectedHash);
      const { code, ...metadata } = issued;
      const { body: preview } = await lookup(code).expect(200).expect('Cache-Control', 'no-store');
      assert.equal(preview.id, privateRoom);
      assert.equal(preview.visibility, 'private');
      assert.equal(preview.role, null);
      assert.deepEqual(Object.keys(preview).sort(), ['capacity', 'category', 'id', 'level', 'memberCount', 'name', 'role', 'tags', 'visibility']);
      await auth(first, 'get', `/rooms/${privateRoom}/detail`).expect(404, denied.body);
      await lookup(`${code[0] === 'A' ? 'B' : 'A'}${code.slice(1)}`).expect(404, denied.body);
      await auth(owner, 'get', codesPath).expect(200, { items: [metadata], nextCursor: null });
      await join(otherRoom, first, { code }).expect(404, denied.body);
      await join(privateRoom, first, { code }).expect(200);
      await auth(first, 'get', `/rooms/${privateRoom}/detail`).expect(200).expect(({ body }) => {
        assert.equal(body.id, privateRoom);
        assert.equal(body.role, 'member');
      });
      await leave(privateRoom, first).expect(204);
      await auth(first, 'get', `/rooms/${privateRoom}/detail`).expect(404, denied.body);
      await auth(moderator, 'delete', `${codesPath}/${issued.id}`).expect(204);
      await lookup(code).expect(404, denied.body);
      await join(privateRoom, first, { code }).expect(404, denied.body);
      const expired = randomBytes(16).toString('base64url');
      await db.roomInviteCode.create({ data: {
        roomId: privateRoom, codeHash: createHash('sha256').update(expired).digest('hex'),
        createdAt: new Date(0), expiresAt: new Date(1000),
      } });
      await join(privateRoom, first, { code: expired }).expect(404, denied.body);
      await lookup(expired).expect(404, denied.body);

      const invite = (actor, target) => auth(actor, 'post', invitesPath).send({ userId: target.id });
      await invite(mentor, first).expect(403);
      const { body: pending } = await invite(moderator, first).expect(200);
      await invite(moderator, first).expect(200, pending);
      await auth(second, 'get', '/rooms/invitations').expect(200, { items: [], nextCursor: null });
      await join(privateRoom, second, { inviteId: pending.id }).expect(404, denied.body);
      await auth(first, 'get', '/rooms/invitations').expect(200, {
        items: [{ ...pending, room: { name: 'Admissions test room' } }], nextCursor: null,
      });
      await db.userBlock.create({ data: { blockerId: first.id, blockedId: moderator.id } });
      await auth(first, 'get', '/rooms/invitations').expect(200, { items: [], nextCursor: null });
      await join(privateRoom, first, { inviteId: pending.id }).expect(404, denied.body);
      await db.userBlock.delete({ where: { blockerId_blockedId: { blockerId: first.id, blockedId: moderator.id } } });
      await join(privateRoom, first, { inviteId: pending.id }).expect(200);
      await join(privateRoom, first, { inviteId: pending.id }).expect(200);
      assert.equal((await db.roomInvite.findUniqueOrThrow({ where: { id: pending.id } })).status, 'accepted');
      await leave(privateRoom, first).expect(204);
      await join(privateRoom, first, { inviteId: pending.id }).expect(404, denied.body);
      const { body: newInvite } = await invite(moderator, first).expect(200);
      await auth(second, 'patch', `${invitesPath}/${newInvite.id}`).send({ decision: 'declined' }).expect(404);
      await auth(first, 'patch', `${invitesPath}/${newInvite.id}`).send({ decision: 'declined' }).expect(200);
      const { body: revokedInvite } = await invite(owner, first).expect(200);
      await auth(moderator, 'patch', `${invitesPath}/${revokedInvite.id}`).send({ decision: 'revoked' }).expect(200);
      await join(privateRoom, first, { inviteId: revokedInvite.id }).expect(404, denied.body);

      const { body: submitted } = await auth(first, 'post', requestsPath).expect(200);
      await auth(first, 'post', requestsPath).expect(200, submitted);
      await auth(first, 'get', requestsPath).expect(404);
      await auth(mentor, 'get', requestsPath).expect(403);
      await auth(moderator, 'get', requestsPath).expect(200, { items: [submitted], nextCursor: null });
      const approved = { ...submitted, status: 'approved' };
      const approve = (actor) => auth(actor, 'patch', `${requestsPath}/${submitted.id}`).send({ decision: 'approved' });
      await approve(mentor).expect(403);
      await approve(moderator).expect(200, approved);
      await approve(moderator).expect(200, approved);
      assert.equal(await db.roomMember.count({ where: { roomId: privateRoom, userId: first.id } }), 1);
      const events = await db.notification.findMany({
        where: { payload: { path: ['requestId'], equals: submitted.id } }, select: { recipientId: true, kind: true },
      });
      assert.deepEqual(events.map(({ recipientId, kind }) => `${recipientId}:${kind}`).sort(), [
        `${owner.id}:join_request`, `${moderator.id}:join_request`, `${first.id}:join_result`,
      ].sort());
      await leave(privateRoom, first).expect(204);
      await approve(moderator).expect(200, approved);
      await join(privateRoom, first).expect(404, denied.body);

      const fullPath = `/rooms/${otherRoom}/join-requests`;
      const { body: waiting } = await auth(second, 'post', fullPath).expect(200);
      await auth(owner, 'patch', `${fullPath}/${waiting.id}`).send({ decision: 'approved' }).expect(409)
        .expect(({ body }) => assert.equal(body.code, 'ROOM_FULL'));
      await auth(owner, 'get', fullPath).expect(200, { items: [waiting], nextCursor: null });
      await auth(owner, 'patch', `${fullPath}/${waiting.id}`).send({ decision: 'rejected' }).expect(200, { ...waiting, status: 'rejected' });
      assert.equal(await db.roomMember.count({ where: { roomId: otherRoom } }), 1);

      const contested = await room(owner, 'private', 2);
      const contestedRequests = `/rooms/${contested}/join-requests`;
      const { body: credential } = await auth(owner, 'post', `/rooms/${contested}/codes`).send({}).expect(201);
      const { body: contender } = await auth(second, 'post', contestedRequests).expect(200);
      const [, reviewed] = await raceRoomAdmissions(db, contested,
        join(contested, first, { code: credential.code }),
        auth(owner, 'patch', `${contestedRequests}/${contender.id}`).send({ decision: 'approved' }),
      );
      const approvalWon = reviewed.ok;
      const admitted = approvalWon ? second : first;
      const deniedUser = approvalWon ? first : second;
      const members = await db.roomMember.findMany({ where: { roomId: contested }, select: { userId: true } });
      assert.deepEqual(members.map(({ userId }) => userId).sort(), [owner.id, admitted.id].sort());
      await auth(admitted, 'get', `/rooms/${contested}/detail`).expect(200);
      await auth(deniedUser, 'get', `/rooms/${contested}/detail`).expect(404, denied.body);
      const persisted = await db.roomJoinRequest.findUniqueOrThrow({ where: { id: contender.id } });
      assert.equal(persisted.status, approvalWon ? 'approved' : 'pending');
      assert.equal(await db.notification.count({ where: {
        recipientId: second.id, kind: 'join_result', payload: { path: ['requestId'], equals: contender.id },
      } }), approvalWon ? 1 : 0);
    } finally {
      if (roomIds.length) await app.get(Database).client.room.deleteMany({ where: { id: { in: roomIds } } });
      await app.close();
      await Promise.all(userIds.map((id) => admin.auth.admin.deleteUser(id)));
    }
  }, 25_000);
}
