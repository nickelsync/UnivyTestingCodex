import { HttpStatus, Injectable } from '@nestjs/common';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ApiException } from '../../common/http/api-exception-filter';
import { parseApiConfig } from '../../config/api-config';

function unavailable(diagnostic: string): ApiException {
  return new ApiException(
    { code: 'PROFILE_SERVICE_UNAVAILABLE', message: 'Profile service unavailable' },
    HttpStatus.SERVICE_UNAVAILABLE,
    diagnostic,
  );
}

const clientOptions = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  global: { fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, {
    ...init,
    signal: AbortSignal.any([AbortSignal.timeout(6000), ...(init?.signal ? [init.signal] : [])]),
  }) },
};

@Injectable()
export class ProfileSupabase {
  private readonly config = parseApiConfig(process.env);
  private readonly privileged?: SupabaseClient;

  constructor() {
    const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: key } = this.config;
    if (url && key) this.privileged = createClient(url, key, clientOptions);
  }

  private server() {
    if (!this.privileged) throw unavailable('Configure SUPABASE_URL and SUPABASE_SECRET_KEY for profile Storage and Auth admin');
    return this.privileged;
  }

  private avatars() {
    return this.server().storage.from('avatars');
  }

  async signAvatar(path: string | null): Promise<string | null> {
    if (!path) return null;
    const { data, error } = await this.avatars().createSignedUrl(path, 300);
    if (!error && data) return data.signedUrl;
    if (error && 'statusCode' in error && String(error.statusCode) === '404') return null;
    throw unavailable('Could not sign an avatar download via Supabase Storage');
  }

  async uploadAvatar(path: string, buffer: Buffer, contentType: string) {
    const { error } = await this.avatars().upload(path, buffer, {
      contentType, cacheControl: '0', upsert: false,
    });
    if (error) throw unavailable('Could not upload an avatar via Supabase Storage');
  }

  async downloadLegacyAvatar(path: string) {
    const { data, error } = await this.avatars().download(path);
    if (error && 'statusCode' in error && String(error.statusCode) === '404') return null;
    if (error || !data) throw unavailable('Could not read a legacy avatar via Supabase Storage');
    return Buffer.from(await data.arrayBuffer());
  }

  async removeAvatars(paths: string[]) {
    if (paths.length === 0) return;
    const { error } = await this.avatars().remove(paths);
    if (error) throw unavailable('Could not remove avatar objects via Supabase Storage');
  }

  async removeAccountAvatars(userId: string) {
    const paths: string[] = [];
    const limit = 100;
    for (let offset = 0; ; offset += limit) {
      const { data, error } = await this.avatars().list(userId, {
        limit, offset, sortBy: { column: 'name', order: 'asc' },
      });
      if (error || !data) throw unavailable('Could not list account avatar objects via Supabase Storage');
      paths.push(...data.filter((entry) => entry.id).map((entry) => `${userId}/${entry.name}`));
      if (data.length < limit) break;
    }
    for (let offset = 0; offset < paths.length; offset += limit) {
      await this.removeAvatars(paths.slice(offset, offset + limit));
    }
  }

  async confirmPassword(userId: string, password: string) {
    const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key } = this.config;
    if (!url || !key) throw unavailable('Configure SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY for password confirmation');
    const { data: userData, error: userError } = await this.server().auth.admin.getUserById(userId);
    if (userError || !userData.user?.email) throw unavailable('Could not read the account for password confirmation');

    // Each confirmation uses its own client and never mutates the caller's session.
    const client = createClient(url, key, clientOptions);
    const { data, error } = await client.auth.signInWithPassword({ email: userData.user.email, password });
    if (error && error.code !== 'invalid_credentials') {
      if (error.status === 429) {
        throw new ApiException({ code: 'TOO_MANY_REQUESTS', message: 'Try again later' }, HttpStatus.TOO_MANY_REQUESTS);
      }
      throw unavailable('Could not verify the password via Supabase Auth');
    }
    if (data.session) await client.auth.signOut({ scope: 'local' });
    if (data.user?.id !== userId) {
      throw new ApiException({ code: 'INVALID_PASSWORD', message: 'The password is incorrect' }, HttpStatus.FORBIDDEN);
    }
  }

  async deleteAuthUser(userId: string) {
    const { error } = await this.server().auth.admin.deleteUser(userId, false);
    if (error) throw unavailable('Could not delete the account via Supabase Auth admin');
  }
}
