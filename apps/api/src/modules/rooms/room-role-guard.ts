import { applyDecorators, HttpStatus, Injectable, SetMetadata, UseGuards, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { canonicalIdSchema, type RoomPermission } from '@univy/shared';
import { Database } from '../../common/database';
import { ApiException } from '../../common/http/api-exception-filter';
import type { AuthenticatedUser } from '../auth/access-policy';
import { requireRoomPermission } from './room-authorization';

const ROOM_PERMISSION = Symbol('room permission');

@Injectable()
export class RoomRoleGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly database: Database) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const permission = this.reflector.get<RoomPermission>(ROOM_PERMISSION, context.getHandler());
    if (!permission) return false;
    const { user, params } = context.switchToHttp().getRequest<{ user?: AuthenticatedUser; params: { roomId?: string } }>();
    if (!user) {
      throw new ApiException({ code: 'AUTH_REQUIRED', message: 'A bearer access token is required' }, HttpStatus.UNAUTHORIZED);
    }
    // Guards run before route parameter pipes.
    const roomId = canonicalIdSchema.safeParse(params.roomId);
    if (!roomId.success) {
      throw new ApiException({ code: 'VALIDATION_ERROR', message: 'Invalid request' }, HttpStatus.BAD_REQUEST);
    }
    await requireRoomPermission(this.database.client, roomId.data, user.id, permission);
    return true;
  }
}

export function RequireRoomPermission(permission: RoomPermission): MethodDecorator {
  return applyDecorators(SetMetadata(ROOM_PERMISSION, permission), UseGuards(RoomRoleGuard));
}
