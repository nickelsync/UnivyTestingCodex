import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  canonicalIdSchema, createRoomCodeSchema, cursorPageQuerySchema, inviteRoomUserSchema, joinRoomSchema,
  resolveRoomInviteSchema, reviewRoomRequestSchema, type CreateRoomCode, type CursorPageQuery, type JoinRoom,
  type RoomInviteDecision, type RoomRequestDecision,
} from '@univy/shared';
import type { AuthenticatedUser } from '../auth/access-policy';
import { RoomAdmissionsService } from './room-admissions-service';
import { RequireRoomPermission } from './room-role-guard';

type AuthRequest = { user: AuthenticatedUser };

@ApiBearerAuth()
@Controller('rooms')
export class RoomAdmissionsController {
  constructor(private readonly admissions: RoomAdmissionsService) {}

  @Post(':roomId/join')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  join(@Req() request: AuthRequest, @Param('roomId', { schema: canonicalIdSchema }) roomId: string,
    @Body({ schema: joinRoomSchema }) input: JoinRoom) {
    return this.admissions.join(roomId, request.user.id, input);
  }

  @Delete(':roomId/members/me')
  @HttpCode(204)
  leave(@Req() request: AuthRequest, @Param('roomId', { schema: canonicalIdSchema }) roomId: string) {
    return this.admissions.leave(roomId, request.user.id);
  }

  @Get(':roomId/codes')
  @RequireRoomPermission('manageAdmissions')
  @Header('Cache-Control', 'no-store')
  codes(@Req() request: AuthRequest, @Param('roomId', { schema: canonicalIdSchema }) roomId: string,
    @Query({ schema: cursorPageQuerySchema }) page: CursorPageQuery) {
    return this.admissions.codes(roomId, request.user.id, page);
  }

  @Post(':roomId/codes')
  @RequireRoomPermission('manageAdmissions')
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  createCode(@Req() request: AuthRequest, @Param('roomId', { schema: canonicalIdSchema }) roomId: string,
    @Body({ schema: createRoomCodeSchema }) input: CreateRoomCode) {
    return this.admissions.createCode(roomId, request.user.id, input);
  }

  @Delete(':roomId/codes/:id')
  @RequireRoomPermission('manageAdmissions')
  @HttpCode(204)
  revokeCode(@Req() request: AuthRequest, @Param('roomId', { schema: canonicalIdSchema }) roomId: string,
    @Param('id', { schema: canonicalIdSchema }) id: string) {
    return this.admissions.revokeCode(roomId, request.user.id, id);
  }

  @Get('invitations')
  @Header('Cache-Control', 'no-store')
  invitations(@Req() request: AuthRequest, @Query({ schema: cursorPageQuerySchema }) page: CursorPageQuery) {
    return this.admissions.invitations(request.user.id, page);
  }

  @Post(':roomId/invitations')
  @RequireRoomPermission('manageAdmissions')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  invite(@Req() request: AuthRequest, @Param('roomId', { schema: canonicalIdSchema }) roomId: string,
    @Body({ schema: inviteRoomUserSchema }) input: { userId: string }) {
    return this.admissions.invite(roomId, request.user.id, input.userId);
  }

  @Patch(':roomId/invitations/:id')
  resolveInvite(@Req() request: AuthRequest, @Param('roomId', { schema: canonicalIdSchema }) roomId: string,
    @Param('id', { schema: canonicalIdSchema }) id: string,
    @Body({ schema: resolveRoomInviteSchema }) input: { decision: RoomInviteDecision }) {
    return this.admissions.resolveInvite(roomId, request.user.id, id, input.decision);
  }

  @Get(':roomId/join-requests')
  @RequireRoomPermission('manageAdmissions')
  @Header('Cache-Control', 'no-store')
  joinRequests(@Req() request: AuthRequest, @Param('roomId', { schema: canonicalIdSchema }) roomId: string,
    @Query({ schema: cursorPageQuerySchema }) page: CursorPageQuery) {
    return this.admissions.joinRequests(roomId, request.user.id, page);
  }

  @Post(':roomId/join-requests')
  @HttpCode(200)
  requestJoin(@Req() request: AuthRequest, @Param('roomId', { schema: canonicalIdSchema }) roomId: string) {
    return this.admissions.requestJoin(roomId, request.user.id);
  }

  @Patch(':roomId/join-requests/:id')
  @RequireRoomPermission('manageAdmissions')
  reviewRequest(@Req() request: AuthRequest, @Param('roomId', { schema: canonicalIdSchema }) roomId: string,
    @Param('id', { schema: canonicalIdSchema }) id: string,
    @Body({ schema: reviewRoomRequestSchema }) input: { decision: RoomRequestDecision }) {
    return this.admissions.reviewRequest(roomId, request.user.id, id, input.decision);
  }
}
