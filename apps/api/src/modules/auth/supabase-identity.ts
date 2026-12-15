import { HttpStatus, Injectable } from '@nestjs/common';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { parseApiConfig } from '../../config/api-config';
import { ApiException } from '../../common/http/api-exception-filter';
import type { AuthenticatedUser } from './access-policy';

const accessTokenClaims = z.object({
  iss: z.string(),
  aud: z.union([z.literal('authenticated'), z.array(z.string()).refine((audiences) => audiences.includes('authenticated'))]),
  role: z.literal('authenticated'),
  sub: z.uuid(),
  exp: z.number().int(),
  nbf: z.number().int().optional(),
  is_anonymous: z.literal(false).optional(),
});

function rejectToken(): never {
  throw new ApiException({ code: 'INVALID_TOKEN', message: 'Invalid or expired access token' }, HttpStatus.UNAUTHORIZED);
}

@Injectable()
export class SupabaseIdentity {
  private readonly client?: SupabaseClient;
  private readonly issuer?: string;

  constructor() {
    const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key } = parseApiConfig(process.env);
    if (url && key) {
      this.client = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });
      this.issuer = `${url}/auth/v1`;
    }
  }

  async verify(token: string): Promise<AuthenticatedUser> {
    if (!this.client) {
      throw new ApiException(
        { code: 'AUTH_UNAVAILABLE', message: 'Authentication unavailable' },
        HttpStatus.SERVICE_UNAVAILABLE,
        'Configure SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY for the API',
      );
    }
    const claimsResult = await this.client.auth.getClaims(token);
    const parsed = accessTokenClaims.safeParse(claimsResult.data?.claims);
    if (claimsResult.error || !parsed.success || parsed.data.iss !== this.issuer) rejectToken();

    const now = Date.now();
    if (parsed.data.exp * 1000 <= now || (parsed.data.nbf ?? 0) * 1000 > now) rejectToken();

    // The Auth record provides the current email confirmation and ban status.
    const { data: { user }, error } = await this.client.auth.getUser(token);
    if (error || !user || user.id !== parsed.data.sub || user.is_anonymous) rejectToken();
    if (!user.email_confirmed_at) {
      throw new ApiException({ code: 'EMAIL_NOT_VERIFIED', message: 'Verify your email to continue' }, HttpStatus.FORBIDDEN);
    }
    if (user.banned_until && Date.parse(user.banned_until) > now) {
      throw new ApiException({ code: 'ACCOUNT_SUSPENDED', message: 'Account is suspended' }, HttpStatus.FORBIDDEN);
    }
    return { id: user.id };
  }
}
