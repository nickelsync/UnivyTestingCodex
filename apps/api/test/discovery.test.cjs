require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { env } = require('node:process');
const { setTimeout: delay } = require('node:timers/promises');
const { URL } = require('node:url');
const { NestFactory } = require('@nestjs/core');
const request = require('supertest');
const { privacyVersion, termsVersion } = require('@univy/shared');
const { AppModule } = require('../dist/app.module.js');
const { Database } = require('../dist/common/database.js');
const { lockUserPair, orderedUserPair } = require('../dist/common/user-pair.js');
const { AccountStatus } = require('../dist/modules/auth/account-status.js');
const { SupabaseIdentity } = require('../dist/modules/auth/supabase-identity.js');
const { DiscoveryService } = require('../dist/modules/discovery/discovery-service.js');

test('requires consent and validates discovery pagination and swipe inputs', async () => {
  const actorId = randomUUID();
  const targetId = randomUUID();
  const app = await NestFactory.create(AppModule, { logger: false });
  try {
    let hasConsent = false;
    const discovery = app.get(DiscoveryService);
    app.get(SupabaseIdentity).verify = async () => ({ id: actorId });
    app.get(AccountStatus).find = async () => ({ profile: null, termsAcceptance: hasConsent ? [{}] : [] });
    discovery.people = async (id, query) => ({ id, query });
    discovery.swipe = async (id, submission) => ({ id, submission });
    await app.init();
    const api = request(app.getHttpServer());
    const people = () => api.get('/discovery/people').auth('fixture.user.token', { type: 'bearer' });
    const swipe = (body) => api.post('/swipes').auth('fixture.user.token', { type: 'bearer' }).send(body);
    await api.get('/discovery/people').expect(401);
    await people().expect(403).expect(({ body }) => assert.equal(body.code, 'CONSENT_REQUIRED'));
    await swipe({ targetId, decision: 'like' }).expect(403);
    hasConsent = true;
    await people().query({ limit: 101 }).expect(400);
    await people().query({ limit: 0 }).expect(400);
    await people().query({ cursor: 'invalid' }).expect(400);
    await swipe({ targetId, decision: 'right' }).expect(400);
    await swipe({ actorId, targetId, decision: 'like' }).expect(400);
    await people().expect(200, { id: actorId, query: { limit: 30 } });
    await people().query({ cursor: targetId.toUpperCase(), limit: '2' }).expect(200, { id: actorId, query: { cursor: targetId, limit: 2 } });
    await swipe({ targetId: targetId.toUpperCase(), decision: 'like' }).expect(200, { id: actorId, submission: { targetId, decision: 'like' } });
  } finally {
    await app.close();
  }
});

if (env.UNIVY_LOCAL_AUTH_TEST === '1') {
  const { createClient } = require('@supabase/supabase-js');

  test('filters people and records one match with two notifications for concurrent likes', async () => {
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
      const searchTerm = `QA ${randomUUID().slice(0, 8)}`;

      async function account({ nickname = searchTerm, tag = 'student', discoverable = true, showSkillsInterests = false } = {}) {
        const email = `discovery-${randomUUID()}@example.com`;
        const password = randomUUID();
        const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
        const id = created.data.user?.id;
        assert.ok(id, 'created temporary account');
        ids.push(id);
        await db.profile.create({ data: {
          id, nickname, tag,
          skills: { create: { slot: 1, name: 'SQL' } },
          interests: { create: { slot: 1, name: 'Music' } },
        } });
        if (discoverable !== null) await db.userPreferences.create({ data: { userId: id, discoverable, showSkillsInterests } });
        return { id, email, password };
      }

      async function signIn({ id, email, password }) {
        const { data } = await publicClient.auth.signInWithPassword({ email, password });
        assert.ok(data.session, 'signed in as temporary account');
        const token = data.session.access_token;
        await api.post('/me/consent').auth(token, { type: 'bearer' }).send({
          termsVersion, privacyVersion, acceptDocuments: true, confirmAge: true,
        }).expect(204);
        return { id, token };
      }

      const actor = await signIn(await account());
      const other = await signIn(await account({ tag: 'mentor', showSkillsInterests: true }));
      const passTarget = await signIn(await account());
      const hidden = await account({ discoverable: false });
      const defaultsToHidden = await account({ discoverable: null });
      const unnamed = await signIn(await account({ nickname: null }));
      const suspended = await signIn(await account());
      const blocked = await account();
      const blocker = await account();
      await db.profile.update({ where: { id: suspended.id }, data: { suspendedAt: new Date() } });
      await db.userBlock.createMany({ data: [
        { blockerId: actor.id, blockedId: blocked.id }, { blockerId: blocker.id, blockedId: actor.id },
      ] });

      const people = (viewer = actor) => api.get('/discovery/people').auth(viewer.token, { type: 'bearer' });
      const swipe = (viewer, { id: targetId }, decision) => api.post('/swipes').auth(viewer.token, { type: 'bearer' }).send({ targetId, decision });
      await people(unnamed).expect(403).expect(({ body }) => assert.equal(body.code, 'ONBOARDING_REQUIRED'));
      await swipe(unnamed, other, 'like').expect(403);
      await people(suspended).expect(403).expect(({ body }) => assert.equal(body.code, 'ACCOUNT_SUSPENDED'));

      const [{ id: firstId }, { id: secondId }] = [other, passTarget].sort((a, b) => a.id.localeCompare(b.id));
      const search = (query) => api.get('/search/users').auth(actor.token, { type: 'bearer' }).query(query);
      await api.get('/search/users').expect(401);
      await search({ tag: 'admin' }).expect(400);
      const { body: firstSearch } = await search({ q: searchTerm.toUpperCase(), limit: 1 }).expect(200).expect('Cache-Control', 'no-store');
      assert.deepEqual(firstSearch.items.map(({ id }) => id), [firstId]);
      assert.equal(firstSearch.nextCursor, firstId);
      const { body: secondSearch } = await search({ q: searchTerm, limit: 1, cursor: firstId }).expect(200);
      assert.deepEqual(secondSearch.items.map(({ id }) => id), [secondId]);
      assert.equal(secondSearch.nextCursor, null);
      const searchProfile = [...firstSearch.items, ...secondSearch.items].find(({ id }) => id === passTarget.id);
      for (const field of ['skills', 'interests', 'avatarPath']) assert.equal(Object.hasOwn(searchProfile, field), false);
      const { body: mentorSearch } = await search({ q: searchTerm, tag: 'mentor' }).expect(200);
      assert.deepEqual(mentorSearch.items.map(({ id }) => id), [other.id]);
      await search({ q: `${searchTerm}%` }).expect(200, { items: [], nextCursor: null });
      const { body: before } = await people().query({ limit: 100 }).expect(200);
      assert.deepEqual(before.items.map(({ id }) => id).filter((id) => ids.includes(id)), [firstId, secondId]);
      const visibleLabels = before.items.find(({ id }) => id === other.id);
      assert.deepEqual(visibleLabels.skills, ['SQL']);
      assert.deepEqual(visibleLabels.interests, ['Music']);
      const privateLabels = before.items.find(({ id }) => id === passTarget.id);
      assert.equal(Object.hasOwn(privateLabels, 'skills'), false);
      assert.equal(Object.hasOwn(privateLabels, 'interests'), false);
      assert.equal(Object.hasOwn(privateLabels, 'avatarPath'), false);
      const firstIndex = before.items.findIndex(({ id }) => id === firstId);
      const previous = firstIndex ? { cursor: before.items[firstIndex - 1].id } : {};
      const { body: firstPage } = await people().query({ ...previous, limit: 1 }).expect(200);
      assert.equal(firstPage.nextCursor, firstId);
      const { body: followingPage } = await people().query({ cursor: firstPage.nextCursor, limit: 1 }).expect(200);
      assert.equal(followingPage.items[0].id, before.items[firstIndex + 1].id);

      for (const unavailable of [actor, hidden, defaultsToHidden, unnamed, suspended, blocked, blocker, { id: randomUUID() }]) {
        await swipe(actor, unavailable, 'like').expect(404).expect(({ body }) => assert.equal(body.code, 'CANDIDATE_NOT_FOUND'));
      }
      await swipe(actor, passTarget, 'pass').expect(200, { matchId: null });
      await swipe(passTarget, actor, 'like').expect(200, { matchId: null });
      await swipe(actor, passTarget, 'like').expect(409).expect(({ body }) => assert.equal(body.code, 'SWIPE_ALREADY_RECORDED'));
      const { body: afterPass } = await people().query({ limit: 100 }).expect(200);
      assert.equal(afterPass.items.some(({ id }) => id === passTarget.id), false);

      const pair = orderedUserPair(actor.id, other.id);
      let likes;
      // Hold the lock until both HTTP requests reach PostgreSQL, so sequential likes cannot satisfy the race test.
      const requestsOverlapped = await db.$transaction(async (tx) => {
        await lockUserPair(tx, pair);
        likes = Promise.allSettled([swipe(actor, other, 'like').expect(200), swipe(other, actor, 'like').expect(200)]);
        const deadline = Date.now() + 2500;
        while (Date.now() < deadline) {
          const [{ waiting }] = await tx.$queryRaw`
            SELECT count(*)::int AS waiting
            FROM pg_locks AS holder
            JOIN pg_locks AS waiter USING (locktype, database, classid, objid, objsubid)
            WHERE holder.locktype = 'advisory' AND holder.pid = pg_backend_pid()
              AND holder.granted AND NOT waiter.granted
          `;
          if (waiting === 2) return true;
          await delay(20);
        }
        return false;
      });
      const responses = (await likes).map((result) => {
        if (result.status === 'rejected') throw result.reason;
        return result.value;
      });
      assert.ok(requestsOverlapped, 'both likes waited for the same pair lock');
      const matchIds = responses.map(({ body }) => body.matchId).filter(Boolean);
      assert.equal(matchIds.length, 1);
      const [matchId] = matchIds;
      const { userLow, userHigh } = pair;
      const matches = await db.match.findMany({ where: pair });
      assert.deepEqual(matches.map(({ id, endedAt }) => ({ id, endedAt })), [{ id: matchId, endedAt: null }]);
      await swipe(actor, other, 'like').expect(200, { matchId });
      await swipe(other, actor, 'like').expect(200, { matchId });
      const notifications = await db.notification.findMany({
        where: { recipientId: { in: ids }, kind: 'match' }, orderBy: { recipientId: 'asc' },
      });
      assert.deepEqual(notifications.map(({ recipientId, payload }) => ({ recipientId, payload })), [
        { recipientId: userLow, payload: { matchId } }, { recipientId: userHigh, payload: { matchId } },
      ]);
      assert.equal(await db.swipe.count({ where: { actorId: { in: ids } } }), 4);
    } finally {
      await app.close();
      await Promise.all(ids.map((id) => admin.auth.admin.deleteUser(id)));
    }
  }, 15_000);
}
