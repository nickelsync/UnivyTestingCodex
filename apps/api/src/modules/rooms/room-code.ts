import { createHash } from 'node:crypto';
import type { Prisma } from '../../generated/prisma/client';

export function hashCode(code: string) {
  return createHash('sha256').update(code).digest('hex');
}

export function activeRoomCode(code: string, now: Date) {
  return {
    codeHash: hashCode(code), revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
  } satisfies Prisma.RoomInviteCodeWhereInput;
}
