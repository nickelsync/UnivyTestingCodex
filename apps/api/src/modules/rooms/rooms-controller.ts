import { Body, Controller, Get, Header, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { canonicalIdSchema, createRoomSchema, roomListQuerySchema, type CreateRoom, type RoomListQuery } from '@univy/shared';
import type { AuthenticatedUser } from '../auth/access-policy';
import { RoomsService } from './rooms-service';

@ApiBearerAuth()
@Controller('rooms')
export class RoomsController {
  constructor(private readonly rooms: RoomsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Req() request: { user: AuthenticatedUser }, @Query({ schema: roomListQuerySchema }) query: RoomListQuery) {
    return this.rooms.list(request.user.id, query, query.scope === 'mine' ? 'mine' : 'visible');
  }

  @Get(':id/detail')
  @Header('Cache-Control', 'no-store')
  detail(@Req() request: { user: AuthenticatedUser }, @Param('id', { schema: canonicalIdSchema }) id: string) {
    return this.rooms.detail(request.user.id, id);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  create(@Req() request: { user: AuthenticatedUser }, @Body({ schema: createRoomSchema }) input: CreateRoom) {
    return this.rooms.create(request.user.id, input);
  }
}
