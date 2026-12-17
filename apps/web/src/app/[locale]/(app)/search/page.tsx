import { userSearchQuerySchema } from '@univy/shared';
import { getTranslations } from 'next-intl/server';
import { SearchPanel } from '@/features/search/search-panel';

export default async function SearchPage({ searchParams }: PageProps<'/[locale]/search'>) {
  const [{ q, tab }, t] = await Promise.all([searchParams, getTranslations('shell')]);
  const initialQuery = userSearchQuerySchema.shape.q.safeParse(q).data ?? '';
  return (
    <div className="grid min-w-0 gap-5">
      <h1 className="text-title font-bold">{t('searchTitle')}</h1>
      <SearchPanel key={JSON.stringify([initialQuery, tab])} initialQuery={initialQuery} initialKind={tab === 'rooms' ? 'rooms' : 'users'} />
    </div>
  );
}
