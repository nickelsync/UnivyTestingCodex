import { Body, Controller, Delete, Get, Header, HttpCode, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  blockUserSchema, canonicalIdSchema, cursorPageQuerySchema, userReportSchema,
  type BlockUser, type CursorPageQuery, type UserReport,
} from '@univy/shared';
import type { AuthenticatedUser } from '../auth/access-policy';
import { SafetyService } from './safety-service';

type AccountRequest = { user: AuthenticatedUser };

@ApiBearerAuth()
@Controller()
export class SafetyController {
  constructor(private readonly safety: SafetyService) {}

  @Get('matches')
  @Header('Cache-Control', 'no-store')
  matches(@Req() request: AccountRequest, @Query({ schema: cursorPageQuerySchema }) query: CursorPageQuery) {
    return this.safety.matches(request.user.id, query);
  }

  @Delete('matches/:id')
  @HttpCode(204)
  unmatch(@Req() request: AccountRequest, @Param('id', { schema: canonicalIdSchema }) id: string) {
    return this.safety.unmatch(request.user.id, id);
  }

  @Get('blocks')
  @Header('Cache-Control', 'no-store')
  blocks(@Req() request: AccountRequest, @Query({ schema: cursorPageQuerySchema }) query: CursorPageQuery) {
    return this.safety.blocks(request.user.id, query);
  }

  @Post('blocks')
  @HttpCode(204)
  block(@Req() request: AccountRequest, @Body({ schema: blockUserSchema }) { userId }: BlockUser) {
    return this.safety.block(request.user.id, userId);
  }

  @Delete('blocks/:userId')
  @HttpCode(204)
  unblock(@Req() request: AccountRequest, @Param('userId', { schema: canonicalIdSchema }) userId: string) {
    return this.safety.unblock(request.user.id, userId);
  }

  @Post('reports')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  report(@Req() request: AccountRequest, @Body({ schema: userReportSchema }) submission: UserReport) {
    return this.safety.report(request.user.id, submission);
  }
}
