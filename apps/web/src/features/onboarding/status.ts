import 'server-only';
import { onboardingStatusSchema } from '@univy/shared';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { getLocale } from 'next-intl/server';
import { accountRequest } from '@/features/auth/api';
import { getPathname } from '@/i18n/navigation';

export const onboardingStatus = cache(async () => {
  const response = await accountRequest('/me/onboarding');
  if (!response?.ok) return 'unavailable';
  const data = await response.json().catch(() => null);
  const parsed = onboardingStatusSchema.safeParse(data?.status);
  return parsed.success ? parsed.data : 'unavailable';
});

export async function requireNickname() {
  if (await onboardingStatus() !== 'complete') {
    redirect(getPathname({ href: '/onboarding', locale: await getLocale() }));
  }
}
