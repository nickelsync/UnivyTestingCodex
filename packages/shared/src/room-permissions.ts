import { z } from 'zod';

export const roomRoleSchema = z.enum(['owner', 'admin', 'mentor', 'moderator', 'member']);
export type RoomRole = z.infer<typeof roomRoleSchema>;

// PRD §5. These are room memberships, independent of profile tags and platform roles.
export const roomPermissions = {
  deleteRoom: ['owner'],
  transferOwnership: ['owner'],
  editSettings: ['owner', 'admin'],
  changeMemberRoles: ['owner', 'admin'],
  manageAdmissions: ['owner', 'admin', 'moderator'],
  manageChannels: ['owner', 'admin', 'mentor'],
  pinMessages: ['owner', 'admin', 'mentor', 'moderator'],
  deleteOthersMessages: ['owner', 'admin', 'moderator'],
  removeMembers: ['owner', 'admin', 'moderator'],
  manageQuizzes: ['owner', 'mentor'],
  manageResources: ['owner', 'admin', 'mentor'],
  clearWhiteboard: ['owner', 'admin', 'mentor', 'moderator'],
  participate: roomRoleSchema.options,
} as const satisfies Record<string, readonly RoomRole[]>;

export type RoomPermission = keyof typeof roomPermissions;

export function hasRoomPermission(role: RoomRole | null, permission: RoomPermission): boolean {
  const roles: readonly RoomRole[] = roomPermissions[permission];
  return role !== null && roles.includes(role);
}

const roleRank = { owner: 5, admin: 4, mentor: 3, moderator: 2, member: 1 } satisfies Record<RoomRole, number>;

export function canChangeRoomMemberRole(actor: RoomRole, current: RoomRole, next: RoomRole): boolean {
  return hasRoomPermission(actor, 'changeMemberRoles') && roleRank[current] < roleRank[actor] && roleRank[next] < roleRank[actor];
}

export function canRemoveRoomMember(actor: RoomRole, target: RoomRole): boolean {
  return target !== 'owner' && hasRoomPermission(actor, 'removeMembers');
}
