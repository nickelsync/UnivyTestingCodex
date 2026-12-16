'use client';

import { QueryClient, QueryClientProvider, useInfiniteQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { ArrowLeft, Heart } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Dialog } from 'radix-ui';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PeopleCandidatesPage, PeopleSwipe, UserProfile } from '@univy/shared';
import { Button } from '@/components/ui/button';
import { useOnline } from '@/lib/use-online';
import { Link } from '@/i18n/navigation';
import { recordSwipe } from './actions';
import { SwipeCard } from './swipe-card';
import { ProfileCard } from '@/features/profile/profile-card';

const queryKey = ['people-candidates'] as const;
const candidateRefreshMs = 5000;

export function SwipeDeck() {
  const [client] = useState(() => new QueryClient());
  return <QueryClientProvider client={client}><PeopleDeck /></QueryClientProvider>;
}

function PeopleDeck() {
  const t = useTranslations('discovery');
  const safety = useTranslations('safety');
  const online = useOnline();
  const client = useQueryClient();
  const deck = useRef<HTMLElement>(null);
  const lastDeckFocus = useRef<HTMLElement | null>(null);
  const submitLock = useRef(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<'gone' | 'failed' | null>(null);
  const [match, setMatch] = useState<UserProfile | null>(null);
  const { data, fetchNextPage, hasNextPage, isError, isFetching, isFetchNextPageError, refetch } = useInfiniteQuery({
    queryKey,
    enabled: !pending,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }): Promise<PeopleCandidatesPage> => {
      const params = new URLSearchParams({ limit: '12' });
      if (pageParam) params.set('cursor', pageParam);
      const response = await fetch(`/api/discovery/people?${params}`, { signal, cache: 'no-store' });
      if (!response.ok) throw new Error('Could not load people');
      return response.json();
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    // Earlier pages have been consumed. Revalidate only the page that can still be shown.
    maxPages: 1,
    retry: false,
    refetchOnWindowFocus: 'always',
    refetchInterval: (query) => query.state.data?.pages[0]?.items.length ? candidateRefreshMs : false,
  });
  const profile = isError ? undefined : data?.pages[0]?.items[0];
  const disabled = !online || pending || Boolean(match);

  useEffect(() => {
    if (online && !pending && !profile && hasNextPage && !isFetching && !isError) void fetchNextPage();
  }, [online, pending, profile, hasNextPage, isFetching, isError, fetchNextPage]);

  useLayoutEffect(() => {
    if (!match && lastDeckFocus.current && !lastDeckFocus.current.isConnected && document.activeElement === document.body) {
      deck.current?.focus({ preventScroll: true });
    }
  });

  async function submit(decision: PeopleSwipe['decision']) {
    if (!profile || disabled || !navigator.onLine || submitLock.current) return;
    submitLock.current = true;
    setPending(true);
    setNotice(null);
    try {
      await client.cancelQueries({ queryKey });
      const result = await recordSwipe({ targetId: profile.id, decision });
      if (result === 'failed') { setNotice(result); return; }
      client.setQueryData<InfiniteData<PeopleCandidatesPage>>(queryKey, (current) => current && ({
        ...current,
        pages: current.pages.map((page) => ({ ...page, items: page.items.filter((item) => item.id !== profile.id) })),
      }));
      if (result === 'gone') setNotice(result);
      else if (result.matchId) setMatch(profile);
    } catch {
      setNotice('failed');
    } finally {
      submitLock.current = false;
      setPending(false);
    }
  }

  return (
    <>
      <section
        ref={deck}
        tabIndex={0}
        aria-label={t('people')}
        aria-describedby={profile ? 'swipe-instructions' : undefined}
        className="grid gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
        onFocusCapture={(event) => { lastDeckFocus.current = event.target; }}
        onBlurCapture={(event) => {
          if (event.target.isConnected && !event.currentTarget.contains(event.relatedTarget)) lastDeckFocus.current = null;
        }}
        onKeyDown={(event) => {
          if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !profile) return;
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          if (!event.repeat) void submit(event.key === 'ArrowLeft' ? 'pass' : 'like');
        }}
      >
        {!online && <p role="status" className="rounded-lg border bg-surface p-4">{t('offline')}</p>}
        {notice && <p role={notice === 'failed' ? 'alert' : 'status'}>{t(notice)}</p>}
        {profile ? (
          <>
            <p id="swipe-instructions" className="text-label text-muted-foreground">{t('instructions')}</p>
            <div aria-live="polite" className="sr-only">{t('current', { name: profile.nickname ?? '' })}</div>
            <SwipeCard key={profile.id} disabled={disabled} onSwipe={submit}><ProfileCard profile={profile} /></SwipeCard>
            <Button variant="ghost" asChild className="justify-self-start"><Link href={`/users/${profile.id}`}>{safety('viewProfile')}</Link></Button>
            <div className="grid grid-cols-2 gap-3">
              <Button variant="outline" className="aria-disabled:opacity-50" aria-disabled={disabled} aria-keyshortcuts="ArrowLeft" onClick={() => void submit('pass')}>
                <ArrowLeft aria-hidden />{t('pass')}
              </Button>
              <Button className="aria-disabled:opacity-50" aria-disabled={disabled} aria-keyshortcuts="ArrowRight" onClick={() => void submit('like')}>
                <Heart aria-hidden />{t('like')}
              </Button>
            </div>
            {pending && <p role="status" className="text-label text-muted-foreground">{t('saving')}</p>}
          </>
        ) : online && (
          <div className="grid justify-items-start gap-3 rounded-lg border bg-surface p-6">
            {isError ? <>
              <p role="alert">{t('loadError')}</p>
              <Button variant="outline" onClick={() => void (isFetchNextPageError ? fetchNextPage() : refetch())}>{t('retry')}</Button>
            </> : isFetching || !data || hasNextPage ? <p role="status">{t('loading')}</p> : <>
              <p role="status">{t('empty')}</p>
              <Button variant="outline" onClick={() => void client.resetQueries({ queryKey })}>{t('refresh')}</Button>
            </>}
          </div>
        )}
      </section>
      <Dialog.Root open={Boolean(match)} onOpenChange={(open) => { if (!open) setMatch(null); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-background/80" />
          <Dialog.Content
            className="fixed inset-x-4 top-1/2 z-50 mx-auto grid max-w-sm -translate-y-1/2 gap-4 rounded-xl border bg-surface p-6"
            onCloseAutoFocus={(event) => { event.preventDefault(); deck.current?.focus(); }}
          >
            <Heart aria-hidden className="size-8 text-accent-text" />
            <Dialog.Title className="text-heading font-bold">{t('matchTitle')}</Dialog.Title>
            <Dialog.Description className="break-words text-muted-foreground">{t('matchDescription', { name: match?.nickname ?? '' })}</Dialog.Description>
            <Dialog.Close asChild><Button>{t('continue')}</Button></Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
