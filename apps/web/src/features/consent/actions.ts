'use server';

import { hasLocale } from 'next-intl';
import { redirect } from 'next/navigation';
import { getPathname } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { consentRequest } from './api';

export async function acceptConsent(requestedLocale: string, termsVersion: string, privacyVersion: string, form: FormData) {
  const locale = hasLocale(routing.locales, requestedLocale) ? requestedLocale : routing.defaultLocale;
  const consent = getPathname({ href: '/consent', locale });
  if (form.get('acceptDocuments') !== 'on' || form.get('confirmAge') !== 'on') {
    redirect(`${consent}?notice=required`);
  }
  const response = await consentRequest({ termsVersion, privacyVersion, acceptDocuments: true, confirmAge: true });
  if (!response?.ok) redirect(`${consent}?notice=${response?.status === 400 ? 'updated' : 'failed'}`);
  redirect(getPathname({ href: '/home', locale }));
}
