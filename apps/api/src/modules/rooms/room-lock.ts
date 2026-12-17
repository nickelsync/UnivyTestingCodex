import type { Prisma, RoomVisibility } from '../../generated/prisma/client';
import { roomNotFound } from './room-authorization';

type LockedRoom = { id: string; visibility: RoomVisibility; capacity: number };

export async function lockRoom(db: Prisma.TransactionClient, roomId: string): Promise<LockedRoom> {
  const [room] = await db.$queryRaw<LockedRoom[]>`
    SELECT id, visibility::text AS visibility, capacity FROM public.rooms WHERE id = ${roomId}::uuid FOR UPDATE
  `;
  if (!room) roomNotFound();
  return room;
}
