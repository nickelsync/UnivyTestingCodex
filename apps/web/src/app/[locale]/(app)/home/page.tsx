import type { CursorPage, RoomSummary } from '@univy/shared';
import { ArrowRight, Layers, Search, UsersRound } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import { accountRequest } from '@/features/auth/api';
import { inputClass } from '@/features/profile/profile-card';
import { readProfile } from '@/features/profile/data';
import { roomCursor } from '@/features/rooms/data';
import { HomeOffline } from '@/features/search/home-offline';
import { RoomCard } from '@/features/search/room-card';
import { getPathname, Link } from '@/i18n/navigation';

export default async function HomePage({ searchParams }: { searchParams: Promise<{ mine?: string | string[] }> }) {
  const cursor = roomCursor((await searchParams).mine);
  const params = new URLSearchParams({ scope: 'mine', limit: '4' });
  if (cursor) params.set('cursor', cursor);
  const [profile, mine, recommended, locale, t, shell, room] = await Promise.all([
    readProfile('/me'),
    accountRequest(`/rooms?${params}`),
    accountRequest('/discovery/rooms?limit=6'),
    getLocale(), getTranslations('home'), getTranslations('shell'), getTranslations('rooms'),
  ]);
  const [myRooms, recommendedRooms] = await Promise.all([readPage(mine), readPage(recommended)]);
  const nickname = profile && profile !== 'missing' ? profile.nickname : null;

  return (
    <div className="grid min-w-0 gap-6">
      <header className="grid min-w-0 gap-4 rounded-xl border bg-linear-to-br from-surface to-background p-4 sm:p-8">
        <h1 className="wrap-anywhere text-display leading-tight font-bold tracking-tight">
          {nickname ? t('greeting', { nickname }) : t('welcome')}
        </h1>
        <form action={getPathname({ href: '/search', locale })} role="search" className="flex min-w-0 flex-wrap gap-2">
          <label className="sr-only" htmlFor="home-query">{shell('search')}</label>
          <input id="home-query" name="q" type="search" maxLength={120} placeholder={shell('search')} className={`${inputClass} min-w-0 flex-1`} />
          <Button type="submit"><Search aria-hidden />{t('search')}</Button>
        </form>
        <HomeOffline />
      </header>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" className="max-w-full text-start"><Link href="/swipe"><UsersRound aria-hidden /><span className="min-w-0 wrap-anywhere">{t('findPeople')}</span></Link></Button>
        <Button asChild variant="outline" className="max-w-full text-start"><Link href="/rooms"><Layers aria-hidden /><span className="min-w-0 wrap-anywhere">{t('browseRooms')}</span></Link></Button>
      </div>
      <section id="my-rooms" aria-labelledby="my-rooms-heading" className="min-w-0 space-y-3">
        <h2 id="my-rooms-heading" className="text-heading font-semibold">{t('myRooms')}</h2>
        <HomeRoomList rooms={myRooms} empty={t('noMyRooms')} error={room('loadError')} />
        <div className="flex flex-wrap gap-2">
          {cursor && <Button asChild variant="outline"><Link href="/home#my-rooms">{room('first')}</Link></Button>}
          {myRooms?.nextCursor && <Button asChild variant="outline"><Link href={`/home?mine=${myRooms.nextCursor}#my-rooms`}>{room('next')}</Link></Button>}
        </div>
      </section>
      <section aria-labelledby="recommended-heading" className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="recommended-heading" className="text-heading font-semibold">{t('recommended')}</h2>
          <Button asChild variant="ghost"><Link href="/search?tab=rooms">{t('findRooms')}<ArrowRight aria-hidden /></Link></Button>
        </div>
        <HomeRoomList rooms={recommendedRooms} empty={t('noRecommended')} error={room('loadError')} />
      </section>
    </div>
  );
}

async function readPage(response: Response | null): Promise<CursorPage<RoomSummary> | null> {
  return response?.ok ? response.json().catch(() => null) : null;
}

function HomeRoomList({ rooms, empty, error }: { rooms: CursorPage<RoomSummary> | null; empty: string; error: string }) {
  if (!rooms) return <p role="alert" className="rounded-lg border bg-surface p-4">{error}</p>;
  if (!rooms.items.length) return <p className="rounded-lg border bg-surface p-4 text-muted-foreground">{empty}</p>;
  return (
    <ul className="grid min-w-0 gap-3 md:grid-cols-2 desktop:grid-cols-3">
      {rooms.items.map((room) => <li className="min-w-0" key={room.id}><RoomCard room={room} /></li>)}
    </ul>
  );
}
