import { HttpStatus, Injectable } from '@nestjs/common';
import { hasRoomPermission, type CreatedRoom, type CreateRoom, type CursorPageQuery, type RoomDetail, type RoomSummary } from '@univy/shared';
import { Database } from '../../common/database';
import { ApiException } from '../../common/http/api-exception-filter';
import { lockProfileAccount } from '../../common/profile-lock';
import type { Prisma, ProfileTag } from '../../generated/prisma/client';

export function summarySelect(userId: string) {
  return {
    id: true, name: true, category: true, tags: true, level: true, visibility: true, capacity: true,
    members: { where: { userId }, select: { role: true } },
    _count: { select: { members: true } },
  } satisfies Prisma.RoomSelect;
}

export function roomSummary({ members, _count, ...room }: Prisma.RoomGetPayload<{ select: ReturnType<typeof summarySelect> }>): RoomSummary {
  return { ...room, role: members[0]?.role ?? null, memberCount: _count.members };
}

function visibleTo(userId: string): Prisma.RoomWhereInput {
  return { OR: [{ visibility: 'public' }, { members: { some: { userId } } }] };
}

@Injectable()
export class RoomsService {
  constructor(private readonly database: Database) {}

  async list(userId: string, { cursor, limit }: CursorPageQuery, scope: 'visible' | 'discovery' | 'mine') {
    const visibility = ({
      visible: visibleTo(userId),
      discovery: { visibility: 'public', members: { none: { userId } } },
      mine: { members: { some: { userId } } },
    } satisfies Record<typeof scope, Prisma.RoomWhereInput>)[scope];
    const rows = await this.database.client.room.findMany({
      where: { ...visibility, id: { gt: cursor } }, select: summarySelect(userId),
      orderBy: { id: 'asc' }, take: limit + 1,
    });
    const items = rows.slice(0, limit).map(roomSummary);
    return { items, nextCursor: rows.length > limit ? items[limit - 1].id : null };
  }

  async detail(userId: string, id: string): Promise<RoomDetail> {
    const room = await this.database.client.room.findFirst({
      where: { id, ...visibleTo(userId) }, select: { ...summarySelect(userId), description: true },
    });
    if (!room) throw new ApiException({ code: 'ROOM_NOT_FOUND', message: 'Room not found or unavailable' }, HttpStatus.NOT_FOUND);
    const { description, ...fields } = room;
    const summary = roomSummary(fields);
    const channels = summary.role ? await this.database.client.roomChannel.findMany({
      where: { roomId: id, room: { members: { some: { userId } } } },
      select: { id: true, name: true }, orderBy: { name: 'asc' },
    }) : [];
    return { ...summary, description, channels, canManageAdmissions: hasRoomPermission(summary.role, 'manageAdmissions') };
  }

  async create(userId: string, input: CreateRoom): Promise<CreatedRoom> {
    return this.database.client.$transaction(async (db) => {
      // Serialize with profile changes and account deletion, which checks room ownership.
      await lockProfileAccount(db, userId);
      const [profile] = await db.$queryRaw<{ tag: ProfileTag; suspendedAt: Date | null }[]>`
        SELECT tag::text AS tag, suspended_at AS "suspendedAt"
        FROM public.profiles WHERE id = ${userId}::uuid FOR SHARE
      `;
      if (profile?.suspendedAt) throw new ApiException(
        { code: 'ACCOUNT_SUSPENDED', message: 'Account is suspended' }, HttpStatus.FORBIDDEN,
      );
      if (profile?.tag !== 'mentor') throw new ApiException(
        { code: 'MENTOR_REQUIRED', message: 'The Mentor tag is required to create a room' }, HttpStatus.FORBIDDEN,
      );
      const room = await db.room.create({
        data: {
          ...input,
          members: { create: { userId, role: 'owner' } },
          channels: { create: { name: 'general' } },
        },
        select: {
          id: true, name: true, description: true, category: true, tags: true,
          level: true, visibility: true, capacity: true,
          channels: { select: { id: true, name: true } },
        },
      });
      return { ...room, members: [{ userId, role: 'owner' }] };
    }, { isolationLevel: 'ReadCommitted' });
  }
}
