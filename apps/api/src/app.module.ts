import { HttpStatus, Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ApiException, ApiExceptionFilter } from './common/http/api-exception-filter';

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }])],
  providers: [
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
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
