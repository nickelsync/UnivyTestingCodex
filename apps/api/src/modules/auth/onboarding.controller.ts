import { Body, Controller, Get, HttpCode, Post, Req } from '@nestjs/common';
import { onboardingSchema, type Onboarding } from '@univy/shared';
import type { AuthenticatedUser } from './access-policy';
import { AccountStatus } from './account-status';

@Controller('me/onboarding')
export class OnboardingController {
  constructor(private readonly accounts: AccountStatus) {}

  @Get()
  async status(@Req() request: { user: AuthenticatedUser }) {
    return { status: await this.accounts.onboardingStatus(request.user.id) };
  }

  @Post()
  @HttpCode(204)
  async submit(
    @Req() request: { user: AuthenticatedUser },
    @Body({ schema: onboardingSchema }) submission: Onboarding,
  ) {
    await this.accounts.submitOnboarding(request.user.id, submission);
  }
}
