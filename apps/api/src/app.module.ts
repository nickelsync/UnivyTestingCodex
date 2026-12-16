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

@Module({
  controllers: [ConsentController, OnboardingController, ProfileController],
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
