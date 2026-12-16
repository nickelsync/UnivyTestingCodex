import type { Prisma } from '../generated/prisma/client';

export async function lockProfileAccount(db: Prisma.TransactionClient, userId: string) {
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'univy-profile:' + userId}, 0))`;
}
