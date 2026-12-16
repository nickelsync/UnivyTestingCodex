require('reflect-metadata');
const assert = require('node:assert/strict');
const { Buffer } = require('node:buffer');
const { randomUUID } = require('node:crypto');
const { env } = require('node:process');
const { URL } = require('node:url');
const { NestFactory } = require('@nestjs/core');
const { ServiceUnavailableException } = require('@nestjs/common');
const request = require('supertest');
const sharp = require('sharp');
const { avatarMaxBytes, termsVersion, privacyVersion, preferenceDefaults } = require('@univy/shared');
const { AppModule } = require('../dist/app.module.js');
const { Database } = require('../dist/common/database.js');
const { SupabaseIdentity } = require('../dist/modules/auth/supabase-identity.js');
const { AccountStatus } = require('../dist/modules/auth/account-status.js');
const { ProfileService } = require('../dist/modules/profiles/profile-service.js');
const { ProfileSupabase } = require('../dist/modules/profiles/profile-supabase.js');

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWMwTpsJAAICATMDms/iAAAAAElFTkSuQmCC', 'base64');
const subject = 'f7479b38-ed41-4753-8dd0-eee0f6b8aafe';

async function geotaggedAvatar(format) {
  const image = await sharp(png).toFormat(format).withExif({
    IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '0/1 0/1 0/1', GPSLongitudeRef: 'E', GPSLongitude: '0/1 0/1 0/1' },
  }).toBuffer();
  assert.ok((await sharp(image).metadata()).exif, 'fixture contains synthetic EXIF');
  return image;
}

async function withApi(run, configure = () => {}) {
  const app = await NestFactory.create(AppModule, { logger: false });
  try {
    configure(app);
    await app.init();
    await run(request(app.getHttpServer()), app);
  } finally {
    await app.close();
  }
}

test('validates profile, preference and deletion inputs before calling the service', async () => {
  const updates = [];
  await withApi(async (api) => {
    const patch = (path, data) => api.patch(path).auth('fixture.user.token', { type: 'bearer' }).send(data);
    await api.get('/me').expect(401);
    await patch('/me', { nickname: 'ab' }).expect(400);
    await patch('/me', { nickname: '名'.repeat(31) }).expect(400);
    await patch('/me', { bio: 'x'.repeat(301) }).expect(400);
    const elevenLabels = Array.from({ length: 11 }, (_, index) => `Item ${index}`);
    await patch('/me', { interests: elevenLabels }).expect(400);
    await patch('/me', { skills: elevenLabels }).expect(400);
    await patch('/me', { skills: ['SQL', ' SQL '] }).expect(400);
    await patch('/me', { tag: 'platform_admin' }).expect(400);
    await patch('/me', { userId: subject, nickname: 'Test learner' }).expect(400);
    await patch('/me', { avatarPath: 'other/avatar.png' }).expect(400);
    await patch('/me/preferences', { locale: 'fr' }).expect(400);
    await patch('/me/preferences', { theme: 'blue' }).expect(400);
    await patch('/me/preferences', {}).expect(400);
    await api.get('/users/not-a-uuid').auth('fixture.user.token', { type: 'bearer' }).expect(400);
    await api.delete('/me').auth('fixture.user.token', { type: 'bearer' }).send({}).expect(400);
    await patch('/me', { nickname: ' Learner ', skills: [' SQL '] }).expect(200);
    await patch('/me', { nickname: '名'.repeat(30), bio: '📚'.repeat(300), interests: elevenLabels.slice(0, 10) }).expect(200);
    await patch('/me/preferences', { locale: 'en', theme: 'system' }).expect(200);
  }, (app) => {
    app.get(SupabaseIdentity).verify = async () => ({ id: subject });
    app.get(AccountStatus).find = async () => ({ profile: null, termsAcceptance: [{ acceptedAt: new Date() }] });
    app.get(ProfileService).updateProfile = async (id, data) => { updates.push([id, data]); };
    app.get(ProfileService).updatePreferences = async (id, data) => { updates.push([id, data]); };
  });
  assert.deepEqual(updates, [
    [subject, { nickname: 'Learner', skills: ['SQL'] }],
    [subject, { nickname: '名'.repeat(30), bio: '📚'.repeat(300), interests: Array.from({ length: 10 }, (_, index) => `Item ${index}`) }],
    [subject, { locale: 'en', theme: 'system' }],
  ]);
});

test('sanitizes supported avatar formats and rejects invalid or oversized uploads', async () => {
  const uploads = [];
  await withApi(async (api) => {
    const upload = () => api.post('/uploads/avatar').auth('fixture.user.token', { type: 'bearer' });
    await upload().expect(400);
    await upload().attach('file', Buffer.from('<svg/>'), { filename: 'avatar.png', contentType: 'image/png' }).expect(415);
    await upload().attach('file', png.subarray(0, 48), 'truncated.png').expect(415);
    await upload().attach('file', Buffer.alloc(avatarMaxBytes + 1), 'avatar.png').expect(413);
    for (const format of ['jpeg', 'png', 'webp']) {
      await upload().attach('file', await geotaggedAvatar(format), {
        filename: 'wrong-extension.jpg', contentType: 'image/jpeg',
      }).expect(201);
    }
  }, (app) => {
    app.get(SupabaseIdentity).verify = async () => ({ id: subject });
    app.get(AccountStatus).find = async () => ({ profile: null, termsAcceptance: [{ acceptedAt: new Date() }] });
    app.get(ProfileService).uploadAvatar = async (...args) => { uploads.push(args); };
  });
  assert.equal(uploads.length, 3);
  for (const [id, cleaned] of uploads) {
    assert.equal(id, subject);
    const metadata = await sharp(cleaned).metadata();
    assert.equal(metadata.format, 'webp');
    assert.equal(metadata.exif, undefined);
  }
});

if (env.UNIVY_LOCAL_AUTH_TEST === '1') {
  const { createClient } = require('@supabase/supabase-js');

  test('persists profile privacy, replaces private avatars, and deletes only after password confirmation', async () => {
    const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key, SUPABASE_SECRET_KEY: secret, DATABASE_URL: database } = env;
    assert.equal(url, 'http://127.0.0.1:54321');
    assert.equal(new URL(database).host, '127.0.0.1:54322');
    const options = { auth: { persistSession: false, autoRefreshToken: false } };
    const admin = createClient(url, secret, options);
    const publicClient = createClient(url, key, options);
    const fixtureIds = new Set();

    async function account() {
      const email = `profile-${randomUUID()}@example.com`;
      const password = randomUUID();
      const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      const id = created.data.user?.id;
      assert.ok(id, 'created test user');
      fixtureIds.add(id);
      const { data } = await publicClient.auth.signInWithPassword({ email, password });
      assert.ok(data.session, 'test account signed in');
      return { id, password, token: data.session.access_token, refresh: data.session.refresh_token };
    }

    try {
      const owner = await account();
      const viewer = await account();
      await withApi(async (api, app) => {
        const db = app.get(Database).client;
        const auth = (method, path) => api[method](path).auth(owner.token, { type: 'bearer' });
        await auth('post', '/me/consent').send({
          termsVersion, privacyVersion, acceptDocuments: true, confirmAge: true,
        }).expect(204);
        const room = await db.room.create({ data: {
          name: 'Delete-account QA room', category: 'Study', level: 'beginner', visibility: 'private',
          members: { create: { userId: owner.id, role: 'owner' } },
        } });
        try {
          const denied = await auth('delete', '/me').send({ password: owner.password }).expect(409);
          assert.equal(denied.body.code, 'ROOM_OWNERSHIP_TRANSFER_REQUIRED');
          const directDelete = await admin.auth.admin.deleteUser(owner.id, false);
          assert.ok(directDelete.error, 'Supabase Auth cannot delete an account that still owns a room');
          await auth('get', '/me').expect(200);
          assert.equal(await db.roomMember.count({ where: { roomId: room.id, userId: owner.id, role: 'owner' } }), 1);
        } finally {
          await db.room.delete({ where: { id: room.id } });
        }
      }, (app) => {
        app.get(ProfileSupabase).removeAccountAvatars = () => assert.fail('Storage must remain untouched for a room Owner');
      });
      await withApi(async (api, app) => {
        const db = app.get(Database).client;
        const auth = (method, path, user = owner) => api[method](path).auth(user.token, { type: 'bearer' });
        const consent = (user) => auth('post', '/me/consent', user).send({
          termsVersion, privacyVersion, acceptDocuments: true, confirmAge: true,
        }).expect(204);
        await auth('get', '/me', viewer).expect(403);
        await consent(owner);
        await consent(viewer);
        await auth('get', '/me/preferences').expect('X-Univy-Preferences-Saved', 'false').expect(200, preferenceDefaults);
        await auth('get', '/me').expect(200, {
          id: owner.id, nickname: null, bio: null, tag: 'student', avatarUrl: null, skills: [], interests: [],
        });
        const profile = { nickname: 'Local mentor', bio: 'Learning', tag: 'mentor', skills: ['SQL', 'TypeScript'], interests: ['Music'] };
        await auth('patch', '/me').send(profile).expect(200, { ...profile, id: owner.id, avatarUrl: null });
        await auth('get', `/users/${owner.id}`, viewer).expect(404);
        await auth('patch', '/me/preferences').send({ discoverable: true, locale: 'en' }).expect(200, {
          ...preferenceDefaults, discoverable: true, locale: 'en',
        });
        await auth('get', '/me/preferences').expect('X-Univy-Preferences-Saved', 'true').expect(200);
        const publicFields = { id: owner.id, nickname: profile.nickname, bio: profile.bio, tag: profile.tag, avatarUrl: null };
        await auth('get', `/users/${owner.id}`, viewer).expect(200, publicFields);
        await auth('patch', '/me/preferences').send({ showSkillsInterests: true, theme: 'system' }).expect(200);
        await auth('patch', '/me').send({ skills: ['TypeScript', 'SQL'], interests: [] }).expect(200, {
          ...publicFields, skills: ['TypeScript', 'SQL'], interests: [],
        });
        await auth('get', `/users/${owner.id}`, viewer).expect(200, {
          ...publicFields, skills: ['TypeScript', 'SQL'], interests: [],
        });
        await auth('patch', '/me/preferences').send({ showSkillsInterests: false }).expect(200);
        await auth('get', `/users/${owner.id}`, viewer).expect(200, publicFields);
        await auth('get', '/me').expect(200, { ...publicFields, skills: ['TypeScript', 'SQL'], interests: [] });
        await auth('patch', '/me/preferences').send({ discoverable: false }).expect(200);
        await auth('get', `/users/${owner.id}`, viewer).expect(404);
        await auth('patch', '/me/preferences').send({ discoverable: true }).expect(200);
        await auth('patch', '/me').send({ interests: ['Music'] }).expect(200);
        const legacyPath = `${owner.id}/legacy.jpeg`;
        const bucket = admin.storage.from('avatars');
        const legacy = await bucket.upload(legacyPath, await geotaggedAvatar('jpeg'), { contentType: 'image/jpeg' });
        assert.equal(legacy.error, null);
        const original = await bucket.createSignedUrl(legacyPath, 60);
        assert.ok(original.data?.signedUrl);
        await db.profile.update({ where: { id: owner.id }, data: { avatarPath: legacyPath } });
        const { body: upgraded } = await auth('get', `/users/${owner.id}`, viewer).expect(200);
        const sanitizedLegacy = await globalThis.fetch(upgraded.avatarUrl);
        assert.equal(sanitizedLegacy.status, 200);
        assert.equal((await sharp(Buffer.from(await sanitizedLegacy.arrayBuffer())).metadata()).exif, undefined);
        assert.equal((await globalThis.fetch(original.data.signedUrl)).ok, false);
        const upload = () => auth('post', '/uploads/avatar').attach('file', png, 'a.png').expect(201);
        const { body: first } = await upload();
        assert.equal((await globalThis.fetch(first.avatarUrl)).status, 200);
        const { body: second } = await upload();
        assert.notEqual(first.avatarUrl, second.avatarUrl);
        assert.equal((await globalThis.fetch(first.avatarUrl)).ok, false);
        const { avatarPath } = await db.profile.findUniqueOrThrow({
          where: { id: owner.id }, select: { avatarPath: true },
        });
        assert.ok(avatarPath, 'avatar is linked to the owner');
        const viewerStorage = createClient(url, key, {
          ...options, global: { headers: { Authorization: `Bearer ${viewer.token}` } },
        }).storage.from('avatars');
        assert.ok((await viewerStorage.download(avatarPath)).error, 'viewer cannot download directly from the private bucket');
        await auth('delete', '/me', viewer).send({ password: owner.password }).expect(403);
        await auth('get', '/me', viewer).expect(200);
        await auth('delete', '/me').send({ password: randomUUID() }).expect(403);
        assert.equal((await globalThis.fetch(second.avatarUrl)).status, 200);
        await auth('delete', '/me').send({ password: owner.password }).expect(503);
        await auth('get', '/me').expect(200);
        assert.equal((await globalThis.fetch(second.avatarUrl)).status, 200);
        await auth('delete', '/me').send({ password: owner.password }).expect(503);
        const { body: pending } = await auth('get', '/me').expect(200);
        assert.equal(pending.avatarUrl, null);
        await auth('delete', '/me').send({ password: owner.password }).expect(204);
        fixtureIds.delete(owner.id);
        await auth('get', '/me').expect(401);
        await auth('get', `/users/${owner.id}`, viewer).expect(404);
        await auth('get', '/me', viewer).expect(200);
        const refresh = await publicClient.auth.refreshSession({ refresh_token: owner.refresh });
        assert.ok(refresh.error, 'a deleted account cannot refresh its original session');
        assert.equal(refresh.data.session, null);
        const deletedRows = await db.$transaction([
          db.supabaseAuthUser.count({ where: { id: owner.id } }),
          db.profile.count({ where: { id: owner.id } }),
          db.profileSkill.count({ where: { profileId: owner.id } }),
          db.profileInterest.count({ where: { profileId: owner.id } }),
          db.userPreferences.count({ where: { userId: owner.id } }),
          db.termsAcceptance.count({ where: { userId: owner.id } }),
        ]);
        assert.ok(deletedRows.every((count) => count === 0), 'deletion removes Auth, profile, labels, preferences and consent');
        assert.equal((await globalThis.fetch(second.avatarUrl)).ok, false);
        const { data: remaining, error } = await admin.storage.from('avatars').list(owner.id);
        assert.equal(error, null);
        assert.equal(remaining?.length, 0);
      }, (app) => {
        const storage = app.get(ProfileSupabase);
        const remove = storage.removeAccountAvatars.bind(storage);
        const deleteUser = storage.deleteAuthUser.bind(storage);
        let failStorageOnce = true;
        let failAuthOnce = true;
        storage.removeAccountAvatars = async (id) => {
          if (failStorageOnce) {
            failStorageOnce = false;
            throw new ServiceUnavailableException();
          }
          return remove(id);
        };
        storage.deleteAuthUser = async (id) => {
          if (failAuthOnce) {
            failAuthOnce = false;
            throw new ServiceUnavailableException();
          }
          return deleteUser(id);
        };
      });
    } finally {
      for (const id of fixtureIds) {
        const { data: objects } = await admin.storage.from('avatars').list(id);
        if (objects?.length) await admin.storage.from('avatars').remove(objects.map(({ name }) => `${id}/${name}`));
        const { error } = await admin.auth.admin.deleteUser(id, false);
        assert.equal(error, null, 'removed local fixture');
      }
    }
  }, 30_000);
}
