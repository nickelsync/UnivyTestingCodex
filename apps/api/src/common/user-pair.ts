import type { Prisma } from '../generated/prisma/client';

export function orderedUserPair(actorId: string, otherId: string) {
  const [userLow, userHigh] = [actorId, otherId].sort();
  return { userLow, userHigh };
}

export async function lockUserPair(db: Prisma.TransactionClient, { userLow, userHigh }: { userLow: string; userHigh: string }) {
  // Use Read Committed so queries after this lock see the previous holder's changes.
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`univy-discovery:${userLow}:${userHigh}`}, 0))`;
}

export function unblockedFrom(actorId: string) {
  return {
    blocksMade: { none: { blockedId: actorId } },
    blocksReceived: { none: { blockerId: actorId } },
  } satisfies Prisma.SupabaseAuthUserWhereInput;
}

export function discoverableFrom(actorId: string) {
  return {
    profile: { nickname: { not: null }, suspendedAt: null },
    preferences: { discoverable: true },
    ...unblockedFrom(actorId),
  } satisfies Prisma.SupabaseAuthUserWhereInput;
}
