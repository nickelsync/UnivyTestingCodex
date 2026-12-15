import { hasLocale } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { headers } from 'next/headers';
import { ThemeProvider } from '@/components/theme-provider';
import { Button } from '@/components/ui/button';
import { getPathname } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import './globals.css';

export default async function GlobalNotFound() {
  // The global 404 has no route params, so read the locale resolved by next-intl's Proxy.
  const requestLocale = (await headers()).get('x-next-intl-locale');
  const locale = hasLocale(routing.locales, requestLocale) ? requestLocale : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: 'notFound' });
  const home = getPathname({ href: '/home', locale });

  return (
    <html lang={locale} suppressHydrationWarning>
      <body>
        <ThemeProvider>
          <main className="mx-auto flex min-h-svh max-w-xl flex-col items-start justify-center gap-5 px-4 py-8 md:px-8">
            <h1 className="wrap-anywhere text-display leading-tight font-bold tracking-tight">{t('title')}</h1>
            <Button asChild>
              <a href={home}>{t('backHome')}</a>
            </Button>
          </main>
        </ThemeProvider>
      </body>
    </html>
  );
}
