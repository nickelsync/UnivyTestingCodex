import { APP_NAME } from '@univy/shared';
import { getTranslations } from 'next-intl/server';
import { LanguageSwitcher } from '@/components/app-shell/language-switcher';
import { AuthForm } from './auth-form';
import type { AuthMode } from './form-state';

export async function AuthScreen({ mode, notice }: { mode: AuthMode; notice?: string | string[] }) {
  const t = await getTranslations('auth');
  return (
    <main className="mx-auto grid min-h-svh max-w-7xl md:grid-cols-2 md:p-8">
      <aside className="hidden rounded-l-lg border bg-surface p-12 md:flex md:flex-col md:justify-between">
        <span className="text-subheading font-bold">{APP_NAME}</span>
        <p className="max-w-sm text-display leading-tight font-bold">{t('tagline')}</p>
      </aside>
      <section className="grid content-center bg-surface px-5 py-8 md:rounded-r-lg md:border md:border-s-0 md:px-10">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-5 flex items-center justify-between gap-2">
            <span className="font-bold md:invisible">{APP_NAME}</span>
            <LanguageSwitcher />
          </div>
          <h1 className="mb-6 text-title leading-tight font-bold">{t(`${mode}Title`)}</h1>
          {notice === 'invalid-link' && <p role="alert" className="mb-4 text-destructive">{t('expired')}</p>}
          {notice === 'updated' && <p role="status" className="mb-4">{t('passwordUpdated')}</p>}
          {notice === 'deleted' && <p role="status" className="mb-4">{t('accountDeleted')}</p>}
          <AuthForm mode={mode} />
        </div>
      </section>
    </main>
  );
}
