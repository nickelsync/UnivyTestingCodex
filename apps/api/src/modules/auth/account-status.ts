import { Injectable } from '@nestjs/common';
import { privacyVersion, termsVersion, type Consent, type Onboarding } from '@univy/shared';
import { Database } from '../../common/database';

@Injectable()
export class AccountStatus {
  constructor(private readonly database: Database) {}

  async find(userId: string) {
    return this.database.client.supabaseAuthUser.findUnique({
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
    await this.database.client.termsAcceptance.upsert({
      where: { userId_termsVersion_privacyVersion: versions },
      create: { ...versions, ageConfirmed: confirmAge },
      update: { ageConfirmed: confirmAge },
    });
  }

  async onboardingStatus(userId: string) {
    const profile = await this.database.client.profile.findUnique({
      where: { id: userId },
      select: { nickname: true },
    });
    if (!profile) return 'new';
    return profile.nickname ? 'complete' : 'skipped';
  }

  async submitOnboarding(userId: string, submission: Onboarding) {
    await this.database.client.$transaction(async (db) => {
      await db.profile.createMany({ data: { id: userId }, skipDuplicates: true });
      if (submission.intent === 'save') {
        await db.profile.updateMany({
          where: { id: userId, nickname: null, suspendedAt: null },
          data: { nickname: submission.nickname, tag: submission.tag },
        });
      }
    });
  }
}
