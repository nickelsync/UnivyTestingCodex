import { Body, Controller, Get, Header, HttpCode, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { roomCodeLookupSchema, roomSearchQuerySchema, userSearchQuerySchema, type RoomSearchQuery, type UserSearchQuery } from '@univy/shared';
import type { AuthenticatedUser } from '../auth/access-policy';
import { SearchService } from './search-service';

type AuthRequest = { user: AuthenticatedUser };

@ApiBearerAuth()
@Controller('search')
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get('users')
  @Header('Cache-Control', 'no-store')
  users(@Req() request: AuthRequest, @Query({ schema: userSearchQuerySchema }) query: UserSearchQuery) {
    return this.search.users(request.user.id, query);
  }

  @Get('rooms')
  @Header('Cache-Control', 'no-store')
  rooms(@Req() request: AuthRequest, @Query({ schema: roomSearchQuerySchema }) query: RoomSearchQuery) {
    return this.search.rooms(request.user.id, query);
  }

  @Post('rooms/code')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  roomByCode(@Req() request: AuthRequest, @Body({ schema: roomCodeLookupSchema }) { code }: { code: string }) {
    return this.search.roomByCode(request.user.id, code);
  }
}
