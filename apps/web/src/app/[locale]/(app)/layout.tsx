import type { ReactNode } from 'react';
import { getLocale, getTranslations } from 'next-intl/server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { authClient } from '@/features/auth/server';
import { consentStatus } from '@/features/consent/api';
import { onboardingStatus } from '@/features/onboarding/status';
import { recoveryCookie } from '@/features/auth/config';
import { getPathname } from '@/i18n/navigation';
import { AppHeader } from '@/components/app-shell/app-header';
import { PrimaryNavigation } from '@/components/app-shell/primary-navigation';
import { readPreferences } from '@/features/profile/data';
import { PreferredTheme } from '@/features/profile/preferred-theme';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const supabase = await authClient();
  const result = await supabase?.auth.getUser();
  const user = result?.data.user;
  const locale = await getLocale();
  if (!user?.email_confirmed_at) redirect(getPathname({ href: '/login', locale }));
  if ((await cookies()).get(recoveryCookie)?.value === user.id) {
    redirect(getPathname({ href: '/update-password', locale }));
  }
  if (await consentStatus() !== 'accepted') redirect(getPathname({ href: '/consent', locale }));
  const setup = await onboardingStatus();
  if (setup === 'new' || setup === 'unavailable') redirect(getPathname({ href: '/onboarding', locale }));
  const [t, preferences] = await Promise.all([getTranslations('shell'), readPreferences()]);

  return (
    <div className="grid min-h-svh grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr_auto] md:grid-cols-[4.5rem_minmax(0,1fr)] md:grid-rows-[auto_1fr] desktop:grid-cols-[14rem_minmax(0,1fr)]">
      <PreferredTheme preference={preferences?.saved ? preferences.theme : undefined} />
      <a
        href="#main-content"
        className="fixed start-4 top-4 z-20 -translate-y-[calc(100%+1.5rem)] rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground focus:translate-y-0"
      >
        {t('skipToContent')}
      </a>
      <AppHeader />
      <PrimaryNavigation />
      <main
        id="main-content"
        tabIndex={-1}
        className="col-start-1 row-start-2 min-w-0 scroll-mt-20 md:col-start-2"
      >
        <div className="mx-auto w-full max-w-6xl px-4 py-8 md:px-8 md:py-10">{children}</div>
      </main>
    </div>
  );
}
