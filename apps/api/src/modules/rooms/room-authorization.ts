import { HttpStatus } from '@nestjs/common';
import { hasRoomPermission, type RoomPermission, type RoomRole } from '@univy/shared';
import { ApiException } from '../../common/http/api-exception-filter';
import type { Prisma } from '../../generated/prisma/client';

export function roomNotFound(): never {
  throw new ApiException({ code: 'ROOM_NOT_FOUND', message: 'Room not found or unavailable' }, HttpStatus.NOT_FOUND);
}

export async function requireRoomPermission(
  db: Pick<Prisma.TransactionClient, 'roomMember'>,
  roomId: string,
  userId: string,
  permission: RoomPermission,
): Promise<RoomRole> {
  const membership = await db.roomMember.findUnique({
    where: { roomId_userId: { roomId, userId } },
    select: { role: true },
  });
  if (!membership) roomNotFound();
  if (!hasRoomPermission(membership.role, permission)) {
    throw new ApiException({
      code: 'ROOM_PERMISSION_DENIED',
      message: 'This room role cannot perform this action',
    }, HttpStatus.FORBIDDEN);
  }
  return membership.role;
}
