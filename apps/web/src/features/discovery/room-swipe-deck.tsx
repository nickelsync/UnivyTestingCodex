'use client';

import { QueryClient, QueryClientProvider, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import type { CursorPage, PeopleSwipe, RoomSummary } from '@univy/shared';
import { ArrowLeft, ArrowRight, Layers } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { RoomMeta } from '@/features/rooms/room-meta';
import { useRouter } from '@/i18n/navigation';
import { useOnline } from '@/lib/use-online';
import { SwipeCard } from './swipe-card';

const queryKey = ['room-candidates'] as const;
const reviewedEvent = 'univy-room-reviewed';
const memory = new Map<string, string>();

function subscribe(listener: () => void) {
  window.addEventListener(reviewedEvent, listener);
  return () => window.removeEventListener(reviewedEvent, listener);
}

function reviewed(key: string) {
  try {
    return memory.get(key) ?? window.sessionStorage.getItem(key) ?? '';
  } catch {
    return memory.get(key) ?? '';
  }
}

function markReviewed(key: string, id: string) {
  const previous = reviewed(key);
  const next = previous ? `${previous} ${id}` : id;
  try {
    window.sessionStorage.setItem(key, next);
    memory.delete(key);
  } catch {
    memory.set(key, next);
  }
  window.dispatchEvent(new Event(reviewedEvent));
}

export function RoomSwipeDeck({ userId }: { userId: string }) {
  const [client] = useState(() => new QueryClient());
  return <QueryClientProvider client={client}><RoomDeck userId={userId} /></QueryClientProvider>;
}

function RoomDeck({ userId }: { userId: string }) {
  const t = useTranslations('discovery');
  const router = useRouter();
  const online = useOnline();
  const client = useQueryClient();
  const deck = useRef<HTMLElement>(null);
  const storageKey = `univy:room-swipes:${userId}`;
  const seen = useSyncExternalStore(subscribe, () => reviewed(storageKey), () => '');
  const dismissed = new Set(seen.split(' '));
  const { data, fetchNextPage, hasNextPage, isError, isFetching, isFetchNextPageError, refetch } = useInfiniteQuery({
    queryKey,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }): Promise<CursorPage<RoomSummary>> => {
      const params = new URLSearchParams({ limit: '12' });
      if (pageParam) params.set('cursor', pageParam);
      const response = await fetch(`/api/discovery/rooms?${params}`, { signal, cache: 'no-store' });
      if (!response.ok) throw new Error('Could not load room candidates');
      return response.json();
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    maxPages: 1,
    retry: false,
  });
  const remaining = isError ? [] : (data?.pages[0]?.items ?? []).filter(({ id }) => !dismissed.has(id));
  const room = remaining[0];

  useEffect(() => {
    if (online && !room && hasNextPage && !isFetching && !isError) void fetchNextPage();
  }, [online, room, hasNextPage, isFetching, isError, fetchNextPage]);

  function swipe(decision: PeopleSwipe['decision']) {
    if (!room || !online || !navigator.onLine || reviewed(storageKey).split(' ').includes(room.id)) return;
    if (remaining.length === 1 && deck.current?.contains(document.activeElement)) deck.current.focus({ preventScroll: true });
    markReviewed(storageKey, room.id);
    if (decision === 'like') router.push(`/rooms/${room.id}`);
  }

  return (
    <section ref={deck} tabIndex={0} aria-label={t('roomCandidates')} className="grid gap-3 rounded-lg"
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !room) return;
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        if (!event.repeat) swipe(event.key === 'ArrowLeft' ? 'pass' : 'like');
      }}>
      {!online && <p role="status" className="rounded-lg border bg-surface p-4">{t('roomOffline')}</p>}
      {room ? <>
        <p className="text-label text-muted-foreground">{t('roomInstructions')}</p>
        <div aria-live="polite" className="sr-only">{t('currentRoom', { name: room.name })}</div>
        <SwipeCard key={room.id} disabled={!online} onSwipe={swipe}>
          <article className="grid min-w-0 gap-4 rounded-lg border bg-surface p-5 sm:p-6">
            <span className="grid size-12 place-items-center rounded-lg bg-accent text-accent-text"><Layers aria-hidden className="size-6" /></span>
            <h2 className="wrap-anywhere text-heading font-bold">{room.name}</h2>
            <RoomMeta room={room} />
          </article>
        </SwipeCard>
        <div className="grid grid-cols-2 gap-3">
          <Button disabled={!online} variant="outline" aria-keyshortcuts="ArrowLeft" onClick={() => swipe('pass')}>
            <ArrowLeft aria-hidden />{t('pass')}
          </Button>
          <Button disabled={!online} aria-keyshortcuts="ArrowRight" onClick={() => swipe('like')}>
            <ArrowRight aria-hidden />{t('openRoom')}
          </Button>
        </div>
      </> : online && <div className="grid justify-items-start gap-3 rounded-lg border bg-surface p-5">
        {isError ? <>
          <p role="alert">{t('roomLoadError')}</p>
          <Button variant="outline" onClick={() => void (isFetchNextPageError ? fetchNextPage() : refetch())}>{t('retry')}</Button>
        </> : isFetching || !data || hasNextPage ? <p role="status">{t('roomLoading')}</p> : <>
          <p role="status">{t('roomEmpty')}</p>
          <Button variant="outline" onClick={() => void client.resetQueries({ queryKey })}>{t('refresh')}</Button>
        </>}
      </div>}
    </section>
  );
}
