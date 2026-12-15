import { Body, Controller, Get, HttpCode, Post, Req } from '@nestjs/common';
import { consentSchema, type Consent } from '@univy/shared';
import { AllowWithoutConsent, type AuthenticatedUser } from './access-policy';
import { AccountStatus } from './account-status';

@Controller('me/consent')
export class ConsentController {
  constructor(private readonly accounts: AccountStatus) {}

  @Get()
  @AllowWithoutConsent()
  async status(@Req() request: { user: AuthenticatedUser }) {
    const account = await this.accounts.find(request.user.id);
    return { accepted: Boolean(account?.termsAcceptance.length) };
  }

  @Post()
  @HttpCode(204)
  @AllowWithoutConsent()
  async accept(
    @Req() request: { user: AuthenticatedUser },
    @Body({ schema: consentSchema }) consent: Consent,
  ) {
    await this.accounts.acceptConsent(request.user.id, consent);
  }
}
