import { getLocale, getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import { AccountForm } from '@/features/profile/account-form';
import { deleteAccount, savePreferences } from '@/features/profile/actions';
import { readPreferences } from '@/features/profile/data';
import { inputClass, panel } from '@/features/profile/profile-card';
import { ThemeChoice } from '@/features/profile/theme-choice';
import { Link } from '@/i18n/navigation';
import { Suspense } from 'react';
import { SafetyList } from '@/features/safety/safety-list';

export default async function SettingsPage({ searchParams }: PageProps<'/[locale]/settings'>) {
  const [preferences, locale, t, { notice, safetyCursor }, safety] = await Promise.all([
    readPreferences(), getLocale(), getTranslations('profile'), searchParams, getTranslations('safety'),
  ]);
  return (
    <div className="max-w-3xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-title font-bold">{t('settings')}</h1>
        <Button asChild variant="outline"><Link href="/profile">{t('backProfile')}</Link></Button>
      </header>
      {notice === 'saved' && <p role="status">{t('preferencesSaved')}</p>}
      {preferences ? (
        <section className={panel}>
          <AccountForm action={savePreferences} label={t('save')}>
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-subheading font-semibold">{t('privacy')}</legend>
              <label className="flex min-h-11 items-center gap-3">
                <input type="checkbox" name="discoverable" className="size-5 shrink-0" defaultChecked={preferences.discoverable} />
                {t('discoverable')}
              </label>
              <label className="flex min-h-11 items-center gap-3">
                <input type="checkbox" name="showSkillsInterests" className="size-5 shrink-0" defaultChecked={preferences.showSkillsInterests} />
                {t('showSkillsInterests')}
              </label>
            </fieldset>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2">{t('language')}
                <select className={inputClass} name="locale" defaultValue={preferences.locale}>
                  <option value="id">{t('indonesian')}</option>
                  <option value="en">{t('english')}</option>
                </select>
              </label>
              <ThemeChoice preference={preferences.saved ? preferences.theme : undefined} />
            </div>
          </AccountForm>
        </section>
      ) : <p role="alert">{t('unavailable')}</p>}
      <Suspense fallback={<p role="status">{safety('loading')}</p>}><SafetyList kind="blocks" cursor={safetyCursor} /></Suspense>
      <details className={panel}>
        <summary className="min-h-11 cursor-pointer py-2 font-semibold text-destructive">{t('deleteTitle')}</summary>
        <p className="mb-4 text-muted-foreground">{t('deleteWarning')}</p>
        <AccountForm action={deleteAccount.bind(null, locale)} label={t('confirmDelete')} danger>
          <label className="grid gap-2">{t('currentPassword')}
            <input className={inputClass} name="password" type="password" autoComplete="current-password" required />
          </label>
        </AccountForm>
      </details>
    </div>
  );
}
