import { getTranslations } from 'next-intl/server';

export default async function RoomsLoading() {
  const t = await getTranslations('rooms');
  return <p role="status" className="rounded-lg border bg-surface p-4">{t('loading')}</p>;
}
