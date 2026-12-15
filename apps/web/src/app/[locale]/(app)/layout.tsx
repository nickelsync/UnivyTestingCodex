import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { AppHeader } from '@/components/app-shell/app-header';
import { PrimaryNavigation } from '@/components/app-shell/primary-navigation';

export default function AppLayout({ children }: { children: ReactNode }) {
  const t = useTranslations('shell');

  return (
    <div className="grid min-h-svh grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr_auto] md:grid-cols-[4.5rem_minmax(0,1fr)] md:grid-rows-[auto_1fr] desktop:grid-cols-[14rem_minmax(0,1fr)]">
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
