import { Body, Controller, Get, Header, HttpCode, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import {
  peopleCandidatesQuerySchema, peopleSwipeSchema, type PeopleCandidatesQuery, type PeopleSwipe,
} from '@univy/shared';
import type { AuthenticatedUser } from '../auth/access-policy';
import { DiscoveryService } from './discovery-service';
import { RoomsService } from '../rooms/rooms-service';

@ApiBearerAuth()
@Controller()
export class DiscoveryController {
  constructor(private readonly discovery: DiscoveryService, private readonly rooms: RoomsService) {}

  @Get('discovery/rooms')
  @Header('Cache-Control', 'no-store')
  roomCandidates(@Req() request: { user: AuthenticatedUser }, @Query({ schema: peopleCandidatesQuerySchema }) query: PeopleCandidatesQuery) {
    return this.rooms.list(request.user.id, query, 'discovery');
  }

  @Get('discovery/people')
  @Header('Cache-Control', 'no-store')
  people(@Req() request: { user: AuthenticatedUser }, @Query({ schema: peopleCandidatesQuerySchema }) query: PeopleCandidatesQuery) {
    return this.discovery.people(request.user.id, query);
  }

  @Post('swipes')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  swipe(@Req() request: { user: AuthenticatedUser }, @Body({ schema: peopleSwipeSchema }) swipe: PeopleSwipe) {
    return this.discovery.swipe(request.user.id, swipe);
  }
}
