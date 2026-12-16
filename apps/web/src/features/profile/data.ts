import 'server-only';
import { cache } from 'react';
import { preferencesSchema, type UserProfile } from '@univy/shared';
import { accountRequest } from '@/features/auth/api';

export const readPreferences = cache(async () => {
  const response = await accountRequest('/me/preferences');
  const result = preferencesSchema.safeParse(response?.ok ? await response.json().catch(() => null) : null);
  return result.success ? {
    ...result.data, saved: response?.headers.get('X-Univy-Preferences-Saved') === 'true',
  } : null;
});

export async function readProfile(path: '/me' | `/users/${string}`) {
  const response = await accountRequest(path);
  if (response?.status === 404) return 'missing';
  if (!response?.ok) return null;
  return await response.json().catch(() => null) as UserProfile | null;
}
