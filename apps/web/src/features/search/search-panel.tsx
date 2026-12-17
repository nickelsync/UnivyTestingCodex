'use client';

import { QueryClient, QueryClientProvider, useInfiniteQuery } from '@tanstack/react-query';
import { type CursorPage, type RoomSummary, type UserProfile } from '@univy/shared';
import { Search, UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Tabs } from 'radix-ui';
import { useEffect, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { inputClass } from '@/features/profile/profile-card';
import { Link } from '@/i18n/navigation';
import { useOnline } from '@/lib/use-online';
import { CodeLookup } from './code-lookup';
import { RoomCard } from './room-card';

type Kind = 'users' | 'rooms';

export function SearchPanel({ initialKind, initialQuery }: { initialKind: Kind; initialQuery: string }) {
  const [client] = useState(() => new QueryClient());
  const [kind, setKind] = useState<Kind>(initialKind);
  const [query, setQuery] = useState(initialQuery);
  const online = useOnline();
  const t = useTranslations('search');

  return (
    <QueryClientProvider client={client}>
      <Tabs.Root value={kind} onValueChange={(value) => setKind(value === 'rooms' ? 'rooms' : 'users')} className="min-w-0 space-y-4">
        <Tabs.List aria-label={t('resultType')} className="grid grid-cols-2 gap-1 rounded-lg border bg-surface p-1">
          <Tabs.Trigger value="users" className={buttonVariants({ variant: kind === 'users' ? 'default' : 'ghost' })}>{t('users')}</Tabs.Trigger>
          <Tabs.Trigger value="rooms" className={buttonVariants({ variant: kind === 'rooms' ? 'default' : 'ghost' })}>{t('rooms')}</Tabs.Trigger>
        </Tabs.List>
        <label className="grid min-w-0 gap-1 font-semibold">
          {t('name')}
          <span className="relative block">
            <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input type="search" maxLength={120} value={query} onChange={(event) => setQuery(event.target.value)} className={`${inputClass} ps-10 font-normal`} />
          </span>
        </label>
        <div role="status">{!online && <p className="rounded-md border bg-surface p-3">{t('offline')}</p>}</div>
        <Tabs.Content value="users">
          {kind === 'users' && <FilteredSearch kind="users" query={query.trim()} online={online} />}
        </Tabs.Content>
        <Tabs.Content value="rooms">
          {kind === 'rooms' && (
            <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,19rem)]">
              <FilteredSearch kind="rooms" query={query.trim()} online={online} />
              <CodeLookup online={online} />
            </div>
          )}
        </Tabs.Content>
      </Tabs.Root>
    </QueryClientProvider>
  );
}

function FilteredSearch({ kind, query, online }: { kind: Kind; query: string; online: boolean }) {
  const t = useTranslations('search');
  const room = useTranslations('rooms');
  const [tag, setTag] = useState('');
  const [category, setCategory] = useState('');
  const [level, setLevel] = useState('');
  const filters = new URLSearchParams();
  if (query) filters.set('q', query);
  if (tag.trim()) filters.set('tag', tag.trim());
  if (category.trim()) filters.set('category', category.trim());
  if (level) filters.set('level', level);
  const filterString = filters.toString();
  const [debounced, setDebounced] = useState(filterString);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(filterString), 300);
    return () => window.clearTimeout(timer);
  }, [filterString]);
  const waiting = filterString !== debounced;
  const results = useInfiniteQuery({
    queryKey: ['search', kind, debounced],
    enabled: online && !waiting,
    gcTime: 0,
    initialPageParam: null as string | null,
    retry: false,
    queryFn: async ({ pageParam, signal }): Promise<CursorPage<UserProfile | RoomSummary>> => {
      const params = new URLSearchParams(debounced);
      params.set('limit', '12');
      if (pageParam) params.set('cursor', pageParam);
      const response = await fetch(`/api/search/${kind}?${params}`, { signal });
      if (!response.ok) throw new Error('Search failed');
      return response.json();
    },
    getNextPageParam: (page) => page.nextCursor,
  });
  const checking = waiting || results.isPending || results.isRefetching;
  const unavailable = results.isLoadingError || results.isRefetchError;
  const items = results.data?.pages.flatMap((page) => page.items) ?? [];
  const showPagination = results.hasNextPage || (results.data?.pages.length ?? 0) > 1;

  return (
    <div className="grid min-w-0 gap-4">
      <fieldset className={`grid min-w-0 gap-3 rounded-lg border bg-surface p-4 ${kind === 'rooms' ? 'sm:grid-cols-3' : 'sm:max-w-sm'}`}>
        <legend className="px-1 font-semibold">{t('filters')}</legend>
        {kind === 'users' ? (
          <label className="grid min-w-0 gap-1 text-label">
            {t('profileTag')}
            <select value={tag} onChange={(event) => setTag(event.target.value)} className={inputClass}>
              <option value="">{t('any')}</option>
              <option value="student">{t('student')}</option>
              <option value="mentor">{t('mentor')}</option>
            </select>
          </label>
        ) : (
          <>
            <label className="grid min-w-0 gap-1 text-label">{room('category')}<input maxLength={120} value={category} onChange={(event) => setCategory(event.target.value)} className={inputClass} /></label>
            <label className="grid min-w-0 gap-1 text-label">{t('roomTag')}<input maxLength={120} value={tag} onChange={(event) => setTag(event.target.value)} className={inputClass} /></label>
            <label className="grid min-w-0 gap-1 text-label">
              {room('level')}
              <select value={level} onChange={(event) => setLevel(event.target.value)} className={inputClass}>
                <option value="">{t('any')}</option>
                <option value="beginner">{room('beginner')}</option>
                <option value="intermediate">{room('intermediate')}</option>
                <option value="advanced">{room('advanced')}</option>
              </select>
            </label>
          </>
        )}
      </fieldset>
      <section aria-label={t('results')} className="min-w-0 space-y-3">
        {online && checking && <p role="status">{t('loading')}</p>}
        {online && !checking && unavailable && (
          <div className="space-y-2">
            <p role="alert">{t('error')}</p>
            <Button variant="outline" onClick={() => void results.refetch()}>{t('retry')}</Button>
          </div>
        )}
        {online && !checking && !unavailable && results.data && (
          <>
            <p role="status" className="text-label text-muted-foreground">{items.length ? t('count', { count: items.length }) : t('empty')}</p>
            {items.length > 0 && (
              <ul className="grid min-w-0 gap-3 sm:grid-cols-2">
                {items.map((item) => (
                  <li className="min-w-0" key={item.id}>{'nickname' in item ? <PersonCard person={item} /> : <RoomCard room={item} />}</li>
                ))}
              </ul>
            )}
            {results.isFetchNextPageError && online && <p role="alert">{t('error')}</p>}
            {showPagination && (
              <Button variant="outline" aria-disabled={!online || results.isFetching || !results.hasNextPage} onClick={() => {
                if (online && !results.isFetching && results.hasNextPage) void results.fetchNextPage();
              }}>
                {results.isFetchingNextPage ? t('loading') : results.hasNextPage ? t('more') : t('end')}
              </Button>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function PersonCard({ person }: { person: UserProfile }) {
  const t = useTranslations('search');
  return (
    <Link href={`/users/${person.id}`} className="flex h-full min-h-touch min-w-0 items-center gap-3 rounded-lg border bg-surface p-4 hover:bg-surface-raised">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent"><UserRound aria-hidden className="size-5 text-accent-text" /></span>
      <span className="grid min-w-0 gap-1">
        <strong className="wrap-anywhere">{person.nickname ?? t('unnamed')}</strong>
        <span className="text-label text-muted-foreground">{t(person.tag)}</span>
      </span>
    </Link>
  );
}
