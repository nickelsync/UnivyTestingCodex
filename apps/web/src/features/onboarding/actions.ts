'use server';

import { onboardingSchema } from '@univy/shared';
import { hasLocale } from 'next-intl';
import { redirect } from 'next/navigation';
import { accountRequest } from '@/features/auth/api';
import { getPathname } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';

export async function submitOnboarding(requestedLocale: string, form: FormData) {
  const locale = hasLocale(routing.locales, requestedLocale) ? requestedLocale : routing.defaultLocale;
  const path = getPathname({ href: '/onboarding', locale });
  const intent = form.get('intent');
  const input = onboardingSchema.safeParse(intent === 'skip' ? { intent } : {
    intent, nickname: form.get('nickname'), tag: form.get('tag'),
  });
  if (!input.success) redirect(`${path}?notice=invalid`);

  const response = await accountRequest('/me/onboarding', input.data);
  if (response?.status === 401) redirect(getPathname({ href: '/login', locale }));
  if (response?.status === 403) redirect(getPathname({ href: '/consent', locale }));
  if (!response?.ok) redirect(`${path}?notice=failed`);
  redirect(getPathname({ href: '/home', locale }));
}
