import { getLocale, getTranslations } from 'next-intl/server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { logout } from '@/features/auth/actions';
import { recoveryCookie } from '@/features/auth/config';
import { authClient } from '@/features/auth/server';
import { consentStatus } from '@/features/consent/api';
import { submitOnboarding } from '@/features/onboarding/actions';
import { onboardingStatus } from '@/features/onboarding/status';
import { getPathname, Link } from '@/i18n/navigation';

export default async function OnboardingPage({ searchParams }: PageProps<'/[locale]/onboarding'>) {
  const locale = await getLocale();
  const client = await authClient();
  const user = (await client?.auth.getUser())?.data.user;
  if (!user?.email_confirmed_at) redirect(getPathname({ href: '/login', locale }));
  if ((await cookies()).get(recoveryCookie)?.value === user.id) {
    redirect(getPathname({ href: '/update-password', locale }));
  }
  if (await consentStatus() !== 'accepted') redirect(getPathname({ href: '/consent', locale }));

  const status = await onboardingStatus();
  if (status === 'complete') redirect(getPathname({ href: '/home', locale }));

  const t = await getTranslations('onboarding');
  const auth = await getTranslations('auth');
  const { notice } = await searchParams;
  return (
    <main className="mx-auto flex min-h-svh max-w-xl flex-col justify-center gap-5 px-4 py-8 md:px-8">
      <div className="grid gap-6 rounded-[var(--radius-lg)] border bg-card p-5 md:p-8">
        <header className="grid gap-2">
          <h1 className="text-title font-bold">{t('title')}</h1>
          <p className="text-muted-foreground">{t('description')}</p>
        </header>
        {status === 'unavailable' ? (
          <>
            <p role="alert" className="text-destructive">{t('unavailable')}</p>
            <Link href="/onboarding" className="justify-self-start text-accent-text underline">{t('retry')}</Link>
          </>
        ) : (
          <form action={submitOnboarding.bind(null, locale)} className="grid gap-5">
            {(notice === 'invalid' || notice === 'failed') && (
              <p role="alert" className="text-destructive">{t(notice)}</p>
            )}
            <div className="grid gap-2">
              <label htmlFor="nickname" className="font-semibold">{t('nickname')}</label>
              <input
                id="nickname" name="nickname" required autoComplete="nickname"
                aria-describedby="nickname-hint"
                className="min-h-11 w-full rounded-md border bg-background px-3 focus-visible:outline-2 focus-visible:outline-ring"
              />
              <p id="nickname-hint" className="text-sm text-muted-foreground">{t('nicknameHint')}</p>
            </div>
            <fieldset className="grid gap-2">
              <legend className="mb-2 font-semibold">{t('tag')}</legend>
              <div className="grid grid-cols-2 gap-2">
                {(['student', 'mentor'] as const).map((tag) => (
                  <label key={tag} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3">
                    <input type="radio" name="tag" value={tag} defaultChecked={tag === 'student'} className="accent-primary" />
                    {t(tag)}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" name="intent" value="save">{t('save')}</Button>
              <Button type="submit" name="intent" value="skip" variant="outline" formNoValidate>{t('skip')}</Button>
            </div>
          </form>
        )}
      </div>
      <form action={logout.bind(null, locale)}>
        <Button type="submit" variant="ghost">{auth('logout')}</Button>
      </form>
    </main>
  );
}
