import { HttpStatus, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiException } from '../../common/http/api-exception-filter';
import { ALLOW_WITHOUT_CONSENT, PUBLIC_ROUTE, type AuthenticatedUser } from './access-policy';
import { AccountStatus } from './account-status';
import { SupabaseIdentity } from './supabase-identity';

interface AuthenticatedRequest {
  headers: { authorization?: string };
  user?: AuthenticatedUser;
}

@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly identity: SupabaseIdentity,
    private readonly accounts: AccountStatus,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const handler = context.getHandler();
    if (this.reflector.get<boolean>(PUBLIC_ROUTE, handler)) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.headers.authorization ?? '';
    const token = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(header)?.[1];
    if (!token) {
      throw new ApiException({ code: 'AUTH_REQUIRED', message: 'A bearer access token is required' }, HttpStatus.UNAUTHORIZED);
    }

    const user = await this.identity.verify(token);
    const account = await this.accounts.find(user.id);
    if (!account) {
      throw new ApiException({ code: 'INVALID_TOKEN', message: 'Account is no longer available' }, HttpStatus.UNAUTHORIZED);
    }
    if (account.profile?.suspendedAt) {
      throw new ApiException({ code: 'ACCOUNT_SUSPENDED', message: 'Account is suspended' }, HttpStatus.FORBIDDEN);
    }
    if (!account.termsAcceptance.length && !this.reflector.get<boolean>(ALLOW_WITHOUT_CONSENT, handler)) {
      throw new ApiException({ code: 'CONSENT_REQUIRED', message: 'Accept the Terms and Privacy Policy to continue' }, HttpStatus.FORBIDDEN);
    }

    request.user = user;
    return true;
  }
}
