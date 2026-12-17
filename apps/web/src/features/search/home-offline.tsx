'use client';

import { useTranslations } from 'next-intl';
import { useOnline } from '@/lib/use-online';

export function HomeOffline() {
  const t = useTranslations('search');
  const online = useOnline();
  return <div role="status">{!online && <p className="rounded-md border bg-surface p-3">{t('offline')}</p>}</div>;
}
