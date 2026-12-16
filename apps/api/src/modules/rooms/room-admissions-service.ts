import { createHash, randomBytes } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import {
  privacyVersion, termsVersion, type CreateRoomCode, type CursorPageQuery, type JoinRoom,
  type RoomInviteDecision, type RoomRequestDecision,
} from '@univy/shared';
import { Database } from '../../common/database';
import { ApiException } from '../../common/http/api-exception-filter';
import { lockUserPair, orderedUserPair, unblockedFrom } from '../../common/user-pair';
import type { Prisma, RoomRole, RoomVisibility } from '../../generated/prisma/client';

type Tx = Prisma.TransactionClient;
type LockedRoom = { id: string; visibility: RoomVisibility; capacity: number };
const managerRoles: RoomRole[] = ['owner', 'admin', 'moderator'];
export function canManageAdmissions(role: RoomRole | null): boolean {
  return role !== null && managerRoles.includes(role);
}
const membership = { roomId: true, userId: true, role: true } as const;
const invitation = { id: true, roomId: true, inviteeId: true, status: true } as const;
const joinRequest = { id: true, roomId: true, requesterId: true, status: true } as const;
const codeMetadata = { id: true, createdAt: true, expiresAt: true, revokedAt: true } as const;

function notFound(): never {
  throw new ApiException({ code: 'ROOM_NOT_FOUND', message: 'Room not found or unavailable' }, HttpStatus.NOT_FOUND);
}

function conflict(code: string, message: string): never {
  throw new ApiException({ code, message }, HttpStatus.CONFLICT);
}

function cursorPage<T extends { id: string }>(rows: T[], limit: number) {
  const items = rows.slice(0, limit);
  return { items, nextCursor: rows.length > limit ? items[limit - 1].id : null };
}

function hashCode(code: string) {
  return createHash('sha256').update(code).digest('hex');
}

@Injectable()
export class RoomAdmissionsService {
  constructor(private readonly database: Database) {}

  join(roomId: string, userId: string, input: JoinRoom) {
    return this.withRoom(roomId, async (db, room, now) => {
      const existing = await this.findMembership(db, roomId, userId);
      if (existing) return existing;
      if ('inviteId' in input) {
        const invite = await db.roomInvite.findFirst({
          where: { id: input.inviteId, roomId, inviteeId: userId, status: 'pending' }, select: { inviterId: true },
        });
        if (!invite) notFound();
        if (invite.inviterId) await this.requireAvailablePair(db, userId, invite.inviterId);
      } else if (room.visibility === 'private') {
        if (!('code' in input)) notFound();
        const code = await db.roomInviteCode.findFirst({
          where: { roomId, codeHash: hashCode(input.code), revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
          select: { id: true },
        });
        if (!code) notFound();
      }

      return this.addMember(db, room, userId, now);
    });
  }

  async leave(roomId: string, userId: string) {
    if (!await this.findMembership(this.database.client, roomId, userId)) return;
    await this.withRoom(roomId, async (db) => {
      const member = await this.findMembership(db, roomId, userId);
      if (!member) return;
      if (member.role === 'owner') conflict('ROOM_OWNERSHIP_TRANSFER_REQUIRED', 'Transfer room ownership before leaving');
      await db.roomMember.delete({ where: { roomId_userId: { roomId, userId } } });
    });
  }

  codes(roomId: string, actorId: string, { cursor, limit }: CursorPageQuery) {
    return this.withRoom(roomId, async (db) => {
      await this.requireManager(db, roomId, actorId);
      return cursorPage(await db.roomInviteCode.findMany({
        where: { roomId, id: { gt: cursor } }, select: codeMetadata, orderBy: { id: 'asc' }, take: limit + 1,
      }), limit);
    });
  }

  createCode(roomId: string, actorId: string, { expiresAt }: CreateRoomCode) {
    return this.withRoom(roomId, async (db, _room, now) => {
      await this.requireManager(db, roomId, actorId);
      const expiry = expiresAt ? new Date(expiresAt) : null;
      if (expiry && expiry <= now) throw new ApiException(
        { code: 'INVALID_EXPIRY', message: 'Code expiry must be in the future' }, HttpStatus.BAD_REQUEST,
      );
      const code = randomBytes(16).toString('base64url');
      const metadata = await db.roomInviteCode.create({
        data: { roomId, createdBy: actorId, codeHash: hashCode(code), expiresAt: expiry }, select: codeMetadata,
      });
      return { ...metadata, code };
    });
  }

  revokeCode(roomId: string, actorId: string, id: string) {
    return this.withRoom(roomId, async (db, _room, now) => {
      await this.requireManager(db, roomId, actorId);
      const code = await db.roomInviteCode.findFirst({ where: { id, roomId }, select: { id: true } });
      if (!code) notFound();
      await db.roomInviteCode.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: now } });
    });
  }

  async invitations(userId: string, { cursor, limit }: CursorPageQuery) {
    const rows = await this.database.client.roomInvite.findMany({
      where: {
        inviteeId: userId, status: 'pending', id: { gt: cursor },
        OR: [{ inviterId: null }, { inviter: unblockedFrom(userId) }],
      },
      select: { ...invitation, room: { select: { name: true } } }, orderBy: { id: 'asc' }, take: limit + 1,
    });
    return cursorPage(rows, limit);
  }

  invite(roomId: string, actorId: string, inviteeId: string) {
    return this.withRoom(roomId, async (db) => {
      await this.requireManager(db, roomId, actorId);
      if (actorId === inviteeId) conflict('ALREADY_ROOM_MEMBER', 'This user is already a room member');
      await this.requireAvailablePair(db, actorId, inviteeId);
      if (await this.findMembership(db, roomId, inviteeId)) conflict('ALREADY_ROOM_MEMBER', 'This user is already a room member');
      const pending = await db.roomInvite.findFirst({ where: { roomId, inviteeId, status: 'pending' }, select: invitation });
      return pending ?? await db.roomInvite.create({ data: { roomId, inviterId: actorId, inviteeId }, select: invitation });
    });
  }

  resolveInvite(roomId: string, actorId: string, id: string, decision: RoomInviteDecision) {
    return this.withRoom(roomId, async (db, _room, now) => {
      if (decision === 'revoked') await this.requireManager(db, roomId, actorId);
      const invite = await db.roomInvite.findFirst({
        where: { roomId, id, inviteeId: decision === 'declined' ? actorId : undefined }, select: invitation,
      });
      if (!invite) notFound();
      if (invite.status === decision) return invite;
      if (invite.status !== 'pending') conflict('INVITE_RESOLVED', 'This invitation has already been resolved');
      return db.roomInvite.update({ where: { id }, data: { status: decision, resolvedAt: now }, select: invitation });
    });
  }

  joinRequests(roomId: string, actorId: string, { cursor, limit }: CursorPageQuery) {
    return this.withRoom(roomId, async (db) => {
      await this.requireManager(db, roomId, actorId);
      return cursorPage(await db.roomJoinRequest.findMany({
        where: { roomId, status: 'pending', id: { gt: cursor }, requester: unblockedFrom(actorId) },
        select: joinRequest, orderBy: { id: 'asc' }, take: limit + 1,
      }), limit);
    });
  }

  requestJoin(roomId: string, requesterId: string) {
    return this.withRoom(roomId, async (db, room) => {
      if (room.visibility === 'public') conflict('ROOM_PUBLIC', 'Join this public room directly');
      if (await this.findMembership(db, roomId, requesterId)) conflict('ALREADY_ROOM_MEMBER', 'You are already a room member');
      const pending = await db.roomJoinRequest.findFirst({ where: { roomId, requesterId, status: 'pending' }, select: joinRequest });
      if (pending) return pending;
      const request = await db.roomJoinRequest.create({ data: { roomId, requesterId }, select: joinRequest });
      const recipients = await db.roomMember.findMany({
        where: { roomId, role: { in: managerRoles }, user: unblockedFrom(requesterId) }, select: { userId: true },
      });
      await db.notification.createMany({ data: recipients.map(({ userId }) => ({
        recipientId: userId, kind: 'join_request', payload: { roomId, requestId: request.id },
      })) });
      return request;
    });
  }

  reviewRequest(roomId: string, actorId: string, id: string, decision: RoomRequestDecision) {
    return this.withRoom(roomId, async (db, room, now) => {
      await this.requireManager(db, roomId, actorId);
      const request = await db.roomJoinRequest.findFirst({ where: { roomId, id }, select: joinRequest });
      if (!request || request.requesterId === actorId) notFound();
      await this.requireAvailablePair(db, actorId, request.requesterId, decision === 'approved');
      if (request.status === decision) return request;
      if (request.status !== 'pending') conflict('JOIN_REQUEST_RESOLVED', 'This join request has already been resolved');
      const reviewed = await db.roomJoinRequest.update({
        where: { id }, data: { status: decision, reviewerId: actorId, resolvedAt: now }, select: joinRequest,
      });
      if (decision === 'approved' && !await this.findMembership(db, roomId, request.requesterId)) {
        await this.addMember(db, room, request.requesterId, now);
      }
      await db.notification.create({
        data: { recipientId: request.requesterId, kind: 'join_result', payload: { roomId, requestId: id, status: decision } },
      });
      return reviewed;
    });
  }

  private withRoom<T>(roomId: string, work: (db: Tx, room: LockedRoom, now: Date) => Promise<T>) {
    return this.database.client.$transaction(async (db) => {
      // All admission paths take this lock before reading membership or claiming a seat.
      const [room] = await db.$queryRaw<LockedRoom[]>`
        SELECT id, visibility::text AS visibility, capacity FROM public.rooms WHERE id = ${roomId}::uuid FOR UPDATE
      `;
      if (!room) notFound();
      const [{ now }] = await db.$queryRaw<{ now: Date }[]>`SELECT statement_timestamp()::timestamptz(3) AS now`;
      return work(db, room, now);
    }, { isolationLevel: 'ReadCommitted' });
  }

  private findMembership(db: Tx, roomId: string, userId: string) {
    return db.roomMember.findUnique({ where: { roomId_userId: { roomId, userId } }, select: membership });
  }

  private async addMember(db: Tx, { id: roomId, capacity }: LockedRoom, userId: string, now: Date) {
    if (await db.roomMember.count({ where: { roomId } }) >= capacity) conflict('ROOM_FULL', 'This room is full');
    const member = await db.roomMember.create({ data: { roomId, userId, role: 'member' }, select: membership });
    await db.roomInvite.updateMany({
      where: { roomId, inviteeId: userId, status: 'pending' }, data: { status: 'accepted', resolvedAt: now },
    });
    await db.roomJoinRequest.updateMany({
      where: { roomId, requesterId: userId, status: 'pending' }, data: { status: 'cancelled', resolvedAt: now },
    });
    return member;
  }

  private async requireManager(db: Tx, roomId: string, actorId: string) {
    const member = await this.findMembership(db, roomId, actorId);
    if (!member) notFound();
    if (!canManageAdmissions(member.role)) throw new ApiException(
      { code: 'ROOM_PERMISSION_DENIED', message: 'This room role cannot manage admissions' }, HttpStatus.FORBIDDEN,
    );
  }

  private async requireAvailablePair(db: Tx, actorId: string, userId: string, requireConsent = false) {
    await lockUserPair(db, orderedUserPair(actorId, userId));
    const target = await db.supabaseAuthUser.findFirst({
      where: {
        id: userId, ...unblockedFrom(actorId), OR: [{ profile: null }, { profile: { suspendedAt: null } }],
        ...(requireConsent && { termsAcceptance: { some: { ageConfirmed: true, termsVersion, privacyVersion } } }),
      },
      select: { id: true },
    });
    if (!target) notFound();
  }
}
