import { APP_NAME } from '@univy/shared';
import { Bell, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { LanguageSwitcher } from './language-switcher';

export function AppHeader() {
  const t = useTranslations('shell');

  return (
    <header className="sticky top-0 z-10 col-start-1 row-start-1 border-b bg-surface md:col-start-2">
      <div className="mx-auto flex min-h-16 w-full max-w-6xl flex-wrap items-center gap-3 px-4 py-2 md:px-8">
        <span className="min-w-0 text-subheading font-bold tracking-tight desktop:hidden">
          {APP_NAME}
        </span>
        <Button
          asChild
          variant="secondary"
          className="hidden w-full max-w-md justify-start desktop:inline-flex desktop:flex-1 desktop:shrink"
        >
          <Link href="/search">
            <Search aria-hidden="true" data-icon="inline-start" />
            {t('search')}
          </Link>
        </Button>
        <div className="ms-auto flex max-w-full flex-wrap items-center justify-end gap-1">
          <Button asChild variant="ghost" size="icon" className="desktop:hidden">
            <Link href="/search" aria-label={t('search')}>
              <Search aria-hidden="true" data-icon="inline-start" />
            </Link>
          </Button>
          <Button asChild variant="ghost" size="icon">
            <Link href="/notifications" aria-label={t('notifications')}>
              <Bell aria-hidden="true" data-icon="inline-start" />
            </Link>
          </Button>
          <LanguageSwitcher />
        </div>
      </div>
    </header>
  );
}
