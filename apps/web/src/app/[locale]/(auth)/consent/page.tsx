import { getLocale, getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { privacyVersion, termsVersion } from '@univy/shared';
import { Button } from '@/components/ui/button';
import { logout } from '@/features/auth/actions';
import { authClient } from '@/features/auth/server';
import { acceptConsent } from '@/features/consent/actions';
import { consentStatus } from '@/features/consent/api';
import { getPathname, Link } from '@/i18n/navigation';

export default async function ConsentPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const client = await authClient();
  const result = await client?.auth.getUser();
  const locale = await getLocale();
  if (!result?.data.user?.email_confirmed_at) redirect(getPathname({ href: '/login', locale }));

  const t = await getTranslations('consent');
  const auth = await getTranslations('auth');
  const status = await consentStatus();
  if (status === 'accepted') redirect(getPathname({ href: '/home', locale }));
  const { notice } = await searchParams;
  const feedback = status === 'denied' || status === 'unavailable'
    ? status
    : notice === 'required' || notice === 'failed' || notice === 'updated' ? notice : null;

  return (
    <main className="mx-auto grid max-w-xl gap-6 px-4 py-10 md:px-8">
      <h1 className="text-title font-bold">{t('title')}</h1>
      {feedback && <p role="alert">{t(feedback)}</p>}
      <nav className="flex flex-wrap gap-4" aria-label={t('documents')}>
        <Link href="/terms" className="text-accent-text underline">{t('terms')}</Link>
        <Link href="/privacy" className="text-accent-text underline">{t('privacy')}</Link>
      </nav>
      {status === 'required' && <form action={acceptConsent.bind(null, locale, termsVersion, privacyVersion)} className="grid gap-4">
        <label className="flex items-start gap-3">
          <input type="checkbox" name="acceptDocuments" required className="mt-1 size-5 shrink-0" />
          <span>{t('acceptDocuments')}</span>
        </label>
        <label className="flex items-start gap-3">
          <input type="checkbox" name="confirmAge" required className="mt-1 size-5 shrink-0" />
          <span>{t('confirmAge')}</span>
        </label>
        <Button type="submit" className="justify-self-start">{t('continue')}</Button>
      </form>}
      <form action={logout.bind(null, locale)}>
        <Button type="submit" variant="outline">{auth('logout')}</Button>
      </form>
    </main>
  );
}
