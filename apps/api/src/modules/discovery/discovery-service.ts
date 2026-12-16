import { HttpStatus, Injectable } from '@nestjs/common';
import type { PeopleCandidatesPage, PeopleCandidatesQuery, PeopleSwipe, PeopleSwipeResult } from '@univy/shared';
import { Database } from '../../common/database';
import { ApiException } from '../../common/http/api-exception-filter';
import { discoverableFrom, lockUserPair, orderedUserPair } from '../../common/user-pair';
import type { Prisma } from '../../generated/prisma/client';
import { discoverableProfileSelect, ProfileService } from '../profiles/profile-service';

@Injectable()
export class DiscoveryService {
  constructor(private readonly database: Database, private readonly profiles: ProfileService) {}

  async people(actorId: string, { cursor, limit }: PeopleCandidatesQuery): Promise<PeopleCandidatesPage> {
    const db = this.database.client;
    await this.requireNickname(db, actorId);
    const rows = await db.profile.findMany({
      where: {
        id: { not: actorId, gt: cursor },
        user: { ...discoverableFrom(actorId), swipesReceived: { none: { actorId } } },
      },
      select: discoverableProfileSelect,
      orderBy: { id: 'asc' },
      take: limit + 1,
    });
    const page = rows.slice(0, limit);
    return {
      items: await Promise.all(page.map((row) => this.profiles.toDiscoverableProfile(row))),
      nextCursor: rows.length > limit ? page[page.length - 1].id : null,
    };
  }

  async swipe(actorId: string, { targetId, decision }: PeopleSwipe): Promise<PeopleSwipeResult> {
    if (actorId === targetId) this.candidateNotFound();
    const pair = orderedUserPair(actorId, targetId);

    return this.database.client.$transaction(async (db) => {
      await lockUserPair(db, pair);
      await this.requireNickname(db, actorId);
      const candidate = await db.profile.findFirst({
        where: { id: targetId, user: discoverableFrom(actorId) }, select: { id: true },
      });
      if (!candidate) this.candidateNotFound();

      const previous = await db.swipe.findUnique({ where: { actorId_targetId: { actorId, targetId } } });
      if (previous && previous.decision !== decision) throw new ApiException(
        { code: 'SWIPE_ALREADY_RECORDED', message: 'This swipe has already been recorded' }, HttpStatus.CONFLICT,
      );
      if (!previous) await db.swipe.create({ data: { actorId, targetId, decision } });
      if (decision === 'pass') return { matchId: null };

      const reciprocalLike = await db.swipe.findUnique({
        where: { actorId_targetId: { actorId: targetId, targetId: actorId }, decision: 'like' },
        select: { actorId: true },
      });
      if (!reciprocalLike) return { matchId: null };

      const existing = await db.match.findUnique({ where: { userLow_userHigh: pair }, select: { id: true, endedAt: true } });
      if (existing) return { matchId: existing.endedAt ? null : existing.id };

      const match = await db.match.create({ data: pair, select: { id: true } });
      await db.notification.createMany({ data: [actorId, targetId].map((recipientId) => ({
        recipientId, kind: 'match', payload: { matchId: match.id },
      })) });
      return { matchId: match.id };
    }, { isolationLevel: 'ReadCommitted' });
  }

  private async requireNickname(db: Prisma.TransactionClient, actorId: string) {
    const profile = await db.profile.findUnique({ where: { id: actorId }, select: { nickname: true, suspendedAt: true } });
    if (profile?.suspendedAt) throw new ApiException(
      { code: 'ACCOUNT_SUSPENDED', message: 'Account is suspended' }, HttpStatus.FORBIDDEN,
    );
    if (!profile?.nickname) throw new ApiException(
      { code: 'ONBOARDING_REQUIRED', message: 'Set a nickname before swiping' }, HttpStatus.FORBIDDEN,
    );
  }

  private candidateNotFound(): never {
    throw new ApiException({ code: 'CANDIDATE_NOT_FOUND', message: 'Candidate not found' }, HttpStatus.NOT_FOUND);
  }
}
