import { HttpStatus, Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ApiException, ApiExceptionFilter } from './common/http/api-exception-filter';
import { AccessGuard } from './modules/auth/access-guard';
import { AccountStatus } from './modules/auth/account-status';
import { SupabaseIdentity } from './modules/auth/supabase-identity';
import { ConsentController } from './modules/auth/consent.controller';
import { OnboardingController } from './modules/auth/onboarding.controller';
import { Database } from './common/database';
import { ProfileController } from './modules/profiles/profile-controller';
import { ProfileService } from './modules/profiles/profile-service';
import { ProfileSupabase } from './modules/profiles/profile-supabase';
import { DiscoveryController } from './modules/discovery/discovery-controller';
import { DiscoveryService } from './modules/discovery/discovery-service';
import { SafetyController } from './modules/safety/safety-controller';
import { SafetyService } from './modules/safety/safety-service';
import { RoomsController } from './modules/rooms/rooms-controller';
import { RoomsService } from './modules/rooms/rooms-service';
import { RoomAdmissionsController } from './modules/rooms/room-admissions-controller';
import { RoomAdmissionsService } from './modules/rooms/room-admissions-service';
import { RoomRoleGuard } from './modules/rooms/room-role-guard';
import { RoomManagementController } from './modules/rooms/room-management-controller';
import { RoomManagementService } from './modules/rooms/room-management-service';
import { SearchController } from './modules/search/search-controller';
import { SearchService } from './modules/search/search-service';

@Module({
  controllers: [
    ConsentController, OnboardingController, ProfileController, DiscoveryController, SafetyController,
    RoomsController, RoomAdmissionsController, RoomManagementController, SearchController,
  ],
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }])],
  providers: [
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AccessGuard },
    AccountStatus,
    SupabaseIdentity,
    Database,
    ProfileService,
    ProfileSupabase,
    DiscoveryService,
    SafetyService,
    RoomsService,
    RoomAdmissionsService,
    RoomRoleGuard,
    RoomManagementService,
    SearchService,
    {
      provide: APP_PIPE,
      useValue: new StandardSchemaValidationPipe({
        exceptionFactory: (issues) => new ApiException({
          code: 'VALIDATION_ERROR',
          message: 'Invalid request',
          details: issues.map(({ path = [] }) => ({
            path: path.map((segment) => String(typeof segment === 'object' ? segment.key : segment)),
          })),
        }, HttpStatus.BAD_REQUEST),
      }),
    },
  ],
})
export class AppModule {}
