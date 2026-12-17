import { HttpStatus, Injectable } from '@nestjs/common';
import type { CursorPage, RoomSearchQuery, RoomSummary, UserProfile, UserSearchQuery } from '@univy/shared';
import { Database } from '../../common/database';
import { ApiException } from '../../common/http/api-exception-filter';
import { discoverableFrom } from '../../common/user-pair';
import { discoverableProfileSelect, ProfileService } from '../profiles/profile-service';
import { activeRoomCode } from '../rooms/room-code';
import { roomSummary, summarySelect } from '../rooms/rooms-service';

function literalMatch(value: string) {
  // Prisma contains uses LIKE. Treat wildcard characters in user input as text.
  return { contains: value.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' } as const;
}

@Injectable()
export class SearchService {
  constructor(private readonly database: Database, private readonly profiles: ProfileService) {}

  async users(actorId: string, { q, tag, cursor, limit }: UserSearchQuery): Promise<CursorPage<UserProfile>> {
    const rows = await this.database.client.profile.findMany({
      where: { id: { not: actorId, gt: cursor }, user: discoverableFrom(actorId), tag, nickname: q ? literalMatch(q) : undefined },
      select: discoverableProfileSelect, orderBy: { id: 'asc' }, take: limit + 1,
    });
    const items = await Promise.all(rows.slice(0, limit).map((row) => this.profiles.toDiscoverableProfile(row)));
    return { items, nextCursor: rows.length > limit ? items[limit - 1].id : null };
  }

  async rooms(actorId: string, { q, category, tag, level, cursor, limit }: RoomSearchQuery): Promise<CursorPage<RoomSummary>> {
    const rows = await this.database.client.room.findMany({
      where: {
        id: { gt: cursor }, visibility: 'public', level,
        name: q ? literalMatch(q) : undefined,
        category: category ? { equals: category, mode: 'insensitive' } : undefined,
        tags: tag ? { has: tag } : undefined,
      },
      select: summarySelect(actorId), orderBy: { id: 'asc' }, take: limit + 1,
    });
    const items = rows.slice(0, limit).map(roomSummary);
    return { items, nextCursor: rows.length > limit ? items[limit - 1].id : null };
  }

  async roomByCode(actorId: string, code: string): Promise<RoomSummary> {
    const result = await this.database.client.roomInviteCode.findFirst({
      where: activeRoomCode(code, new Date()), select: { room: { select: summarySelect(actorId) } },
    });
    if (!result) throw new ApiException({ code: 'ROOM_NOT_FOUND', message: 'Room not found or unavailable' }, HttpStatus.NOT_FOUND);
    return roomSummary(result.room);
  }
}
