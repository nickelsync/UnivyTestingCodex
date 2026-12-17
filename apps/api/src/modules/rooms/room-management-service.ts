import { HttpStatus, Injectable } from '@nestjs/common';
import {
  canChangeRoomMemberRole, canRemoveRoomMember, privacyVersion, termsVersion,
  type ChangeRoomMemberRole, type CursorPage, type CursorPageQuery, type RoomChannelSummary,
  type RoomMemberSummary, type RoomPermission, type RoomRole,
} from '@univy/shared';
import { Database } from '../../common/database';
import { ApiException } from '../../common/http/api-exception-filter';
import { lockProfileAccount } from '../../common/profile-lock';
import { lockUserPair, orderedUserPair, unblockedFrom } from '../../common/user-pair';
import type { Prisma } from '../../generated/prisma/client';
import { requireRoomPermission, roomNotFound } from './room-authorization';
import { lockRoom } from './room-lock';

type Tx = Prisma.TransactionClient;
const channelSelect = { id: true, name: true } as const;
const activeProfile = { OR: [{ profile: null }, { profile: { suspendedAt: null } }] } satisfies Prisma.SupabaseAuthUserWhereInput;

function conflict(code: string, message: string): never {
  throw new ApiException({ code, message }, HttpStatus.CONFLICT);
}

function page<T>(rows: T[], limit: number, id: (row: T) => string): CursorPage<T> {
  const items = rows.slice(0, limit);
  return { items, nextCursor: rows.length > limit ? id(items[limit - 1]) : null };
}

@Injectable()
export class RoomManagementService {
  constructor(private readonly database: Database) {}

  members(roomId: string, actorId: string, { cursor, limit }: CursorPageQuery) {
    return this.withPermission(roomId, actorId, 'participate', async (db) => {
      const rows = await db.roomMember.findMany({
        where: { roomId, userId: { gt: cursor }, user: { ...unblockedFrom(actorId), ...activeProfile } },
        orderBy: { userId: 'asc' }, take: limit + 1,
        select: { userId: true, role: true, user: { select: { profile: { select: { nickname: true } } } } },
      });
      const items: RoomMemberSummary[] = rows.map(({ userId, role, user }) => ({
        userId, role, nickname: user.profile?.nickname ?? null,
      }));
      return page(items, limit, ({ userId }) => userId);
    });
  }

  changeRole(roomId: string, actorId: string, userId: string, role: ChangeRoomMemberRole['role']) {
    return this.withPermission(roomId, actorId, 'changeMemberRoles', async (db, actorRole) => {
      const current = await this.targetRole(db, roomId, actorId, userId, activeProfile);
      if (!canChangeRoomMemberRole(actorRole, current, role)) this.roleDenied();
      const key = { roomId, userId };
      if (current !== role) {
        await db.roomMember.update({ where: { roomId_userId: key }, data: { role } });
        await db.roomAuditLog.create({ data: {
          roomId, actorId, targetUserId: userId, action: 'member_role_changed', oldRole: current, newRole: role,
        } });
      }
      return { userId, role };
    });
  }

  removeMember(roomId: string, actorId: string, userId: string) {
    return this.withPermission(roomId, actorId, 'removeMembers', async (db, actorRole) => {
      const role = await this.targetRole(db, roomId, actorId, userId);
      if (!canRemoveRoomMember(actorRole, role)) this.roleDenied();
      await db.roomMember.delete({ where: { roomId_userId: { roomId, userId } } });
      await db.roomAuditLog.create({ data: {
        roomId, actorId, targetUserId: userId, action: 'member_removed', oldRole: role,
      } });
    });
  }

  transferOwnership(roomId: string, actorId: string, userId: string) {
    return this.database.client.$transaction(async (db) => {
      // Account deletion checks room ownership under this same account lock.
      await lockProfileAccount(db, userId);
      await lockRoom(db, roomId);
      await requireRoomPermission(db, roomId, actorId, 'transferOwnership');
      if (actorId === userId) conflict('ALREADY_ROOM_OWNER', 'Choose another member to own this room');
      const oldRole = await this.targetRole(db, roomId, actorId, userId, {
        ...activeProfile,
        termsAcceptance: { some: { ageConfirmed: true, termsVersion, privacyVersion } },
      });
      // The partial unique index requires demotion before promotion.
      await db.roomMember.update({ where: { roomId_userId: { roomId, userId: actorId } }, data: { role: 'admin' } });
      await db.roomMember.update({ where: { roomId_userId: { roomId, userId } }, data: { role: 'owner' } });
      await db.roomAuditLog.create({ data: {
        roomId, actorId, targetUserId: userId, action: 'ownership_transferred', oldRole, newRole: 'owner',
      } });
      return { ownerId: userId };
    }, { isolationLevel: 'ReadCommitted' });
  }

  channels(roomId: string, actorId: string, { cursor, limit }: CursorPageQuery) {
    return this.withPermission(roomId, actorId, 'participate', async (db) => {
      const rows = await db.roomChannel.findMany({
        where: { roomId, id: { gt: cursor } }, orderBy: { id: 'asc' }, take: limit + 1, select: channelSelect,
      });
      return page(rows, limit, ({ id }) => id);
    });
  }

  createChannel(roomId: string, actorId: string, name: string) {
    return this.withPermission(roomId, actorId, 'manageChannels', async (db) => {
      await this.requireUnusedChannelName(db, roomId, name);
      const channel = await db.roomChannel.create({ data: { roomId, name }, select: channelSelect });
      await db.roomAuditLog.create({ data: { roomId, actorId, channelId: channel.id, action: 'channel_created' } });
      return channel;
    });
  }

  renameChannel(roomId: string, actorId: string, channelId: string, name: string) {
    return this.withPermission(roomId, actorId, 'manageChannels', async (db) => {
      const channel = await this.channel(db, roomId, channelId);
      if (channel.name === name) return channel;
      this.requireNonDefaultChannel(channel);
      await this.requireUnusedChannelName(db, roomId, name);
      const updated = await db.roomChannel.update({ where: { id: channelId }, data: { name }, select: channelSelect });
      await db.roomAuditLog.create({ data: { roomId, actorId, channelId, action: 'channel_renamed' } });
      return updated;
    });
  }

  deleteChannel(roomId: string, actorId: string, channelId: string) {
    return this.withPermission(roomId, actorId, 'manageChannels', async (db) => {
      this.requireNonDefaultChannel(await this.channel(db, roomId, channelId));
      await db.roomChannel.delete({ where: { id: channelId } });
      await db.roomAuditLog.create({ data: { roomId, actorId, channelId, action: 'channel_deleted' } });
    });
  }

  private withPermission<T>(roomId: string, actorId: string, permission: RoomPermission, run: (db: Tx, role: RoomRole) => Promise<T>) {
    return this.database.client.$transaction(async (db) => {
      await lockRoom(db, roomId);
      return run(db, await requireRoomPermission(db, roomId, actorId, permission));
    }, { isolationLevel: 'ReadCommitted' });
  }

  private async targetRole(db: Tx, roomId: string, actorId: string, userId: string, eligibility?: Prisma.SupabaseAuthUserWhereInput) {
    await lockUserPair(db, orderedUserPair(actorId, userId));
    const member = await db.roomMember.findFirst({
      where: { roomId, userId, user: { ...eligibility, ...unblockedFrom(actorId) } },
      select: { role: true },
    });
    if (!member) roomNotFound();
    return member.role;
  }

  private async channel(db: Tx, roomId: string, id: string): Promise<RoomChannelSummary> {
    const channel = await db.roomChannel.findFirst({ where: { roomId, id }, select: channelSelect });
    if (!channel) roomNotFound();
    return channel;
  }

  private async requireUnusedChannelName(db: Tx, roomId: string, name: string) {
    if (await db.roomChannel.findUnique({ where: { roomId_name: { roomId, name } }, select: { id: true } })) {
      conflict('CHANNEL_NAME_TAKEN', 'This room already has a channel with this name');
    }
  }

  private requireNonDefaultChannel(channel: RoomChannelSummary) {
    if (channel.name === 'general') conflict('DEFAULT_CHANNEL_REQUIRED', 'The general channel must stay available');
  }

  private roleDenied(): never {
    throw new ApiException({ code: 'ROOM_PERMISSION_DENIED', message: 'This room role cannot manage the target member' }, HttpStatus.FORBIDDEN);
  }
}
