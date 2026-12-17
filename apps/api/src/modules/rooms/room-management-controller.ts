import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import {
  canonicalIdSchema, changeRoomMemberRoleSchema, cursorPageQuerySchema, roomChannelNameSchema, transferRoomOwnershipSchema,
  type ChangeRoomMemberRole, type CursorPageQuery, type RoomChannelName, type TransferRoomOwnership,
} from '@univy/shared';
import type { AuthenticatedUser } from '../auth/access-policy';
import { RoomManagementService } from './room-management-service';
import { RequireRoomPermission } from './room-role-guard';

type AuthRequest = { user: AuthenticatedUser };

@ApiBearerAuth()
@Controller('rooms/:roomId')
export class RoomManagementController {
  constructor(private readonly rooms: RoomManagementService) {}

  @Get('members')
  @Header('Cache-Control', 'no-store')
  @RequireRoomPermission('participate')
  members(@Req() { user }: AuthRequest, @Param('roomId', { schema: canonicalIdSchema }) roomId: string,
    @Query({ schema: cursorPageQuerySchema }) page: CursorPageQuery) {
    return this.rooms.members(roomId, user.id, page);
  }

  @Patch('members/:userId/role')
  @RequireRoomPermission('changeMemberRoles')
  changeRole(@Req() { user }: AuthRequest, @Param('roomId', { schema: canonicalIdSchema }) roomId: string,
    @Param('userId', { schema: canonicalIdSchema }) userId: string,
    @Body({ schema: changeRoomMemberRoleSchema }) { role }: ChangeRoomMemberRole) {
    return this.rooms.changeRole(roomId, user.id, userId, role);
  }

  @Delete('members/:userId')
  @HttpCode(204)
  @RequireRoomPermission('removeMembers')
  removeMember(@Req() { user }: AuthRequest, @Param('roomId', { schema: canonicalIdSchema }) roomId: string,
    @Param('userId', { schema: canonicalIdSchema }) userId: string) {
    return this.rooms.removeMember(roomId, user.id, userId);
  }

  @Post('ownership')
  @HttpCode(200)
  @RequireRoomPermission('transferOwnership')
  transferOwnership(@Req() { user }: AuthRequest, @Param('roomId', { schema: canonicalIdSchema }) roomId: string,
    @Body({ schema: transferRoomOwnershipSchema }) { userId }: TransferRoomOwnership) {
    return this.rooms.transferOwnership(roomId, user.id, userId);
  }

  @Get('channels')
  @Header('Cache-Control', 'no-store')
  @RequireRoomPermission('participate')
  channels(@Req() { user }: AuthRequest, @Param('roomId', { schema: canonicalIdSchema }) roomId: string,
    @Query({ schema: cursorPageQuerySchema }) page: CursorPageQuery) {
    return this.rooms.channels(roomId, user.id, page);
  }

  @Post('channels')
  @RequireRoomPermission('manageChannels')
  createChannel(@Req() { user }: AuthRequest, @Param('roomId', { schema: canonicalIdSchema }) roomId: string,
    @Body({ schema: roomChannelNameSchema }) { name }: RoomChannelName) {
    return this.rooms.createChannel(roomId, user.id, name);
  }

  @Patch('channels/:channelId')
  @RequireRoomPermission('manageChannels')
  renameChannel(@Req() { user }: AuthRequest, @Param('roomId', { schema: canonicalIdSchema }) roomId: string,
    @Param('channelId', { schema: canonicalIdSchema }) channelId: string,
    @Body({ schema: roomChannelNameSchema }) { name }: RoomChannelName) {
    return this.rooms.renameChannel(roomId, user.id, channelId, name);
  }

  @Delete('channels/:channelId')
  @HttpCode(204)
  @RequireRoomPermission('manageChannels')
  deleteChannel(@Req() { user }: AuthRequest, @Param('roomId', { schema: canonicalIdSchema }) roomId: string,
    @Param('channelId', { schema: canonicalIdSchema }) channelId: string) {
    return this.rooms.deleteChannel(roomId, user.id, channelId);
  }
}
