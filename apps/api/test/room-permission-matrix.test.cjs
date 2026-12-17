require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { NestFactory, Reflector } = require('@nestjs/core');
const request = require('supertest');
const {
  canChangeRoomMemberRole, canRemoveRoomMember, hasRoomPermission, roomPermissions, roomRoleSchema,
} = require('@univy/shared');
const { AppModule } = require('../dist/app.module.js');
const { Database } = require('../dist/common/database.js');
const { AccountStatus } = require('../dist/modules/auth/account-status.js');
const { SupabaseIdentity } = require('../dist/modules/auth/supabase-identity.js');
const { RoomAdmissionsService } = require('../dist/modules/rooms/room-admissions-service.js');
const { RoomManagementService } = require('../dist/modules/rooms/room-management-service.js');
const { RequireRoomPermission, RoomRoleGuard } = require('../dist/modules/rooms/room-role-guard.js');

const roles = ['owner', 'admin', 'mentor', 'moderator', 'member'];
// Expected cells from PRD §5, in the role order above.
const expected = {
  deleteRoom: [1, 0, 0, 0, 0],
  transferOwnership: [1, 0, 0, 0, 0],
  editSettings: [1, 1, 0, 0, 0],
  changeMemberRoles: [1, 1, 0, 0, 0],
  manageAdmissions: [1, 1, 0, 1, 0],
  manageChannels: [1, 1, 1, 0, 0],
  pinMessages: [1, 1, 1, 1, 0],
  deleteOthersMessages: [1, 1, 0, 1, 0],
  removeMembers: [1, 1, 0, 1, 0],
  manageQuizzes: [1, 0, 1, 0, 0],
  manageResources: [1, 1, 1, 0, 0],
  clearWhiteboard: [1, 1, 1, 1, 0],
  participate: [1, 1, 1, 1, 1],
};

test('the matrix fixture covers every room role and permission', () => {
  assert.deepEqual([...roomRoleSchema.options].sort(), [...roles].sort());
  assert.deepEqual(Object.keys(roomPermissions).sort(), Object.keys(expected).sort());
});

test.each(Object.entries(expected))('%s enforces every PRD cell in the policy and guard', async (permission, row) => {
  assert.equal(row.length, roles.length);
  const roomId = randomUUID();
  const userId = randomUUID();
  const fixture = { handler() {} };
  RequireRoomPermission(permission)(fixture, 'handler', Object.getOwnPropertyDescriptor(fixture, 'handler'));
  const context = {
    getHandler: () => fixture.handler,
    switchToHttp: () => ({ getRequest: () => ({ params: { roomId }, user: { id: userId } }) }),
  };

  for (const [index, role] of [...roles, null].entries()) {
    const allowed = row[index] === 1;
    const database = { client: { roomMember: { findUnique: async ({ where }) => {
      assert.deepEqual(where, { roomId_userId: { roomId, userId } });
      return role === null ? null : { role };
    } } } };
    const guard = new RoomRoleGuard(new Reflector(), database);
    assert.equal(hasRoomPermission(role, permission), allowed, `${permission} for ${role}`);
    if (allowed) {
      assert.equal(await guard.canActivate(context), true);
    } else {
      await assert.rejects(() => guard.canActivate(context), (error) => {
        assert.equal(error.getStatus(), role === null ? 404 : 403);
        assert.equal(error.body.code, role === null ? 'ROOM_NOT_FOUND' : 'ROOM_PERMISSION_DENIED');
        return true;
      });
    }
  }
});

test('role changes only affect and assign ranks below the actor and removal protects the owner', () => {
  const assignableBelow = {
    owner: ['admin', 'mentor', 'moderator', 'member'],
    admin: ['mentor', 'moderator', 'member'],
    mentor: [],
    moderator: [],
    member: [],
  };
  for (const [index, actor] of roles.entries()) {
    const assignable = assignableBelow[actor];
    for (const current of roles) {
      assert.equal(canRemoveRoomMember(actor, current), current !== 'owner' && expected.removeMembers[index] === 1, `${actor} removes ${current}`);
      for (const next of roles) {
        assert.equal(canChangeRoomMemberRole(actor, current, next), assignable.includes(current) && assignable.includes(next),
          `${actor} changes ${current} to ${next}`);
      }
    }
  }
});

test('Stage 9 endpoints enforce the matrix for each room role', async () => {
  const roomId = randomUUID();
  const userId = randomUUID();
  const target = randomUUID();
  const path = `/rooms/${roomId}`;
  const routes = [
    ['get', 'members', 'participate', 'members', 200],
    ['patch', `members/${target}/role`, 'changeMemberRoles', 'changeRole', 200, { role: 'member' }],
    ['delete', `members/${target}`, 'removeMembers', 'removeMember', 204],
    ['post', 'ownership', 'transferOwnership', 'transferOwnership', 200, { userId: target }],
    ['get', 'channels', 'participate', 'channels', 200],
    ['post', 'channels', 'manageChannels', 'createChannel', 201, { name: 'study' }],
    ['patch', `channels/${target}`, 'manageChannels', 'renameChannel', 200, { name: 'study' }],
    ['delete', `channels/${target}`, 'manageChannels', 'deleteChannel', 204],
    ['get', 'codes', 'manageAdmissions', 'codes', 200],
    ['post', 'codes', 'manageAdmissions', 'createCode', 201, {}],
    ['delete', `codes/${target}`, 'manageAdmissions', 'revokeCode', 204],
    ['post', 'invitations', 'manageAdmissions', 'invite', 200, { userId: target }],
    ['get', 'join-requests', 'manageAdmissions', 'joinRequests', 200],
    ['patch', `join-requests/${target}`, 'manageAdmissions', 'reviewRequest', 200, { decision: 'approved' }],
  ];
  const app = await NestFactory.create(AppModule, { logger: false });
  try {
    let role = null;
    app.get(SupabaseIdentity).verify = async () => ({ id: userId });
    app.get(AccountStatus).find = async () => ({ profile: null, termsAcceptance: [{}] });
    Object.defineProperty(app.get(Database), 'client', { value: { roomMember: {
      findUnique: async ({ where: { roomId_userId: key } }) =>
        key.roomId === roomId && key.userId === userId && role !== null ? { role } : null,
    } } });
    const calls = [];
    const services = { management: app.get(RoomManagementService), admissions: app.get(RoomAdmissionsService) };
    for (const [, , permission, handler] of routes) {
      const service = permission === 'manageAdmissions' ? services.admissions : services.management;
      service[handler] = async () => { calls.push(handler); return {}; };
    }
    await app.init();
    const api = request(app.getHttpServer());
    for (const [index, persona] of [...roles, null].entries()) {
      role = persona;
      for (const [verb, suffix, permission, handler, success, body] of routes) {
        const allowed = expected[permission][index] === 1;
        const label = `${verb.toUpperCase()} ${suffix} for ${persona}`;
        const call = api[verb](`${path}/${suffix}`).auth('fixture.user.token', { type: 'bearer' });
        if (body) call.send(body);
        const result = await call;
        assert.equal(result.status, allowed ? success : persona === null ? 404 : 403, label);
        assert.deepEqual(calls.splice(0), allowed ? [handler] : [], label);
      }
    }
  } finally {
    await app.close();
  }
});
