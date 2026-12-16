import { HttpStatus, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';
import { ApiException } from './http/api-exception-filter';

@Injectable()
export class Database implements OnModuleDestroy {
  private prisma?: PrismaClient;

  get client() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new ApiException(
        { code: 'AUTH_UNAVAILABLE', message: 'Authentication unavailable' },
        HttpStatus.SERVICE_UNAVAILABLE,
        'Configure DATABASE_URL for the API database connection',
      );
    }
    this.prisma ??= new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
    return this.prisma;
  }

  async onModuleDestroy() {
    await this.prisma?.$disconnect();
  }
}
