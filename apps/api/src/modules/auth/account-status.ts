import { HttpStatus, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { privacyVersion, termsVersion, type Consent, type Onboarding } from '@univy/shared';
import { PrismaClient } from '../../generated/prisma/client';
import { ApiException } from '../../common/http/api-exception-filter';

@Injectable()
export class AccountStatus implements OnModuleDestroy {
  private prisma?: PrismaClient;

  private database() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new ApiException(
        { code: 'AUTH_UNAVAILABLE', message: 'Authentication unavailable' },
        HttpStatus.SERVICE_UNAVAILABLE,
        'Configure DATABASE_URL for the API account status check',
      );
    }
    this.prisma ??= new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
    return this.prisma;
  }

  async find(userId: string) {
    return this.database().supabaseAuthUser.findUnique({
      where: { id: userId },
      select: {
        profile: { select: { suspendedAt: true } },
        termsAcceptance: {
          where: { ageConfirmed: true, termsVersion, privacyVersion },
          select: { acceptedAt: true },
          take: 1,
        },
      },
    });
  }

  async acceptConsent(userId: string, { termsVersion, privacyVersion, confirmAge }: Consent) {
    const versions = { userId, termsVersion, privacyVersion };
    await this.database().termsAcceptance.upsert({
      where: { userId_termsVersion_privacyVersion: versions },
      create: { ...versions, ageConfirmed: confirmAge },
      update: { ageConfirmed: confirmAge },
    });
  }

  async onboardingStatus(userId: string) {
    const profile = await this.database().profile.findUnique({
      where: { id: userId },
      select: { nickname: true },
    });
    if (!profile) return 'new';
    return profile.nickname ? 'complete' : 'skipped';
  }

  async submitOnboarding(userId: string, submission: Onboarding) {
    await this.database().$transaction(async (db) => {
      await db.profile.createMany({ data: { id: userId }, skipDuplicates: true });
      if (submission.intent === 'save') {
        await db.profile.updateMany({
          where: { id: userId, nickname: null, suspendedAt: null },
          data: { nickname: submission.nickname, tag: submission.tag },
        });
      }
    });
  }

  async onModuleDestroy() {
    await this.prisma?.$disconnect();
  }
}
