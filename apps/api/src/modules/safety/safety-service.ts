import { HttpStatus, Injectable } from '@nestjs/common';
import type { ActiveMatch, BlockedUser, CursorPage, CursorPageQuery, UserReport, UserReportResult } from '@univy/shared';
import { Database } from '../../common/database';
import { ApiException } from '../../common/http/api-exception-filter';
import { discoverableFrom, lockUserPair, orderedUserPair, unblockedFrom } from '../../common/user-pair';
import type { Prisma } from '../../generated/prisma/client';

const userSummary = { id: true, profile: { select: { nickname: true } } } satisfies Prisma.SupabaseAuthUserSelect;

@Injectable()
export class SafetyService {
  constructor(private readonly database: Database) {}

  async matches(actorId: string, { cursor, limit }: CursorPageQuery): Promise<CursorPage<ActiveMatch>> {
    const available = { ...unblockedFrom(actorId), profile: { suspendedAt: null } };
    const rows = await this.database.client.match.findMany({
      where: {
        id: { gt: cursor }, endedAt: null,
        OR: [{ userLow: actorId, high: available }, { userHigh: actorId, low: available }],
      },
      select: { id: true, userLow: true, low: { select: userSummary }, high: { select: userSummary } },
      orderBy: { id: 'asc' },
      take: limit + 1,
    });
    const page = rows.slice(0, limit);
    return {
      items: page.map(({ id, userLow, low, high }) => {
        const other = userLow === actorId ? high : low;
        return { id, userId: other.id, nickname: other.profile?.nickname ?? null };
      }),
      nextCursor: rows.length > limit ? page[page.length - 1].id : null,
    };
  }

  async unmatch(actorId: string, id: string): Promise<void> {
    await this.database.client.$transaction(async (db) => {
      const pair = await db.match.findFirst({
        where: { id, OR: [{ userLow: actorId }, { userHigh: actorId }] },
        select: { userLow: true, userHigh: true },
      });
      if (!pair) throw new ApiException({ code: 'MATCH_NOT_FOUND', message: 'Match not found' }, HttpStatus.NOT_FOUND);
      await lockUserPair(db, pair);
      await this.endMatch(db, pair);
    }, { isolationLevel: 'ReadCommitted' });
  }

  async blocks(actorId: string, { cursor, limit }: CursorPageQuery): Promise<CursorPage<BlockedUser>> {
    const rows = await this.database.client.userBlock.findMany({
      where: { blockerId: actorId, blockedId: { gt: cursor } },
      select: { blocked: { select: userSummary } },
      orderBy: { blockedId: 'asc' },
      take: limit + 1,
    });
    const page = rows.slice(0, limit).map(({ blocked }) => ({ userId: blocked.id, nickname: blocked.profile?.nickname ?? null }));
    return { items: page, nextCursor: rows.length > limit ? page[page.length - 1].userId : null };
  }

  async block(actorId: string, targetId: string): Promise<void> {
    this.requireOtherUser(actorId, targetId);
    const pair = orderedUserPair(actorId, targetId);
    await this.database.client.$transaction(async (db) => {
      await lockUserPair(db, pair);
      await this.requireKnownUser(db, actorId, targetId);
      await db.userBlock.createMany({ data: { blockerId: actorId, blockedId: targetId }, skipDuplicates: true });
      await this.endMatch(db, pair);
    }, { isolationLevel: 'ReadCommitted' });
  }

  async unblock(actorId: string, targetId: string): Promise<void> {
    this.requireOtherUser(actorId, targetId);
    await this.database.client.$transaction(async (db) => {
      await lockUserPair(db, orderedUserPair(actorId, targetId));
      await db.userBlock.deleteMany({ where: { blockerId: actorId, blockedId: targetId } });
    }, { isolationLevel: 'ReadCommitted' });
  }

  async report(actorId: string, { targetKind, targetId, reason }: UserReport): Promise<UserReportResult> {
    this.requireOtherUser(actorId, targetId);
    return this.database.client.$transaction(async (db) => {
      await lockUserPair(db, orderedUserPair(actorId, targetId));
      await this.requireKnownUser(db, actorId, targetId);
      const data = { reporterId: actorId, targetKind, targetId, reason };
      const select = { id: true };
      const pending = await db.report.findFirst({ where: { ...data, status: 'pending' }, select });
      const report = pending ?? await db.report.create({ data, select });
      return { reportId: report.id };
    }, { isolationLevel: 'ReadCommitted' });
  }

  private requireOtherUser(actorId: string, targetId: string) {
    if (actorId === targetId) throw new ApiException(
      { code: 'INVALID_TARGET', message: 'Choose another user' }, HttpStatus.BAD_REQUEST,
    );
  }

  private async requireKnownUser(db: Prisma.TransactionClient, actorId: string, targetId: string) {
    // A past match or the caller's own block remains a valid safety target after it disappears from discovery.
    const target = await db.supabaseAuthUser.findFirst({
      where: {
        id: targetId,
        OR: [
          discoverableFrom(actorId),
          { matchesLow: { some: { userHigh: actorId } } },
          { matchesHigh: { some: { userLow: actorId } } },
          { blocksReceived: { some: { blockerId: actorId } } },
        ],
      },
      select: { id: true },
    });
    if (!target) throw new ApiException({ code: 'USER_NOT_FOUND', message: 'User not found' }, HttpStatus.NOT_FOUND);
  }

  private async endMatch(db: Prisma.TransactionClient, { userLow, userHigh }: ReturnType<typeof orderedUserPair>) {
    // Keep the row for DM history and use the database clock for its end time.
    await db.$executeRaw`UPDATE public.matches SET ended_at = GREATEST(statement_timestamp(), created_at)
      WHERE user_low = ${userLow}::uuid AND user_high = ${userHigh}::uuid AND ended_at IS NULL`;
  }
}
