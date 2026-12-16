import { ChevronRight, Layers, Plus } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import type { RoomSummary } from '@univy/shared';
import { Button } from '@/components/ui/button';
import { inputClass, panel } from '@/features/profile/profile-card';
import { readProfile } from '@/features/profile/data';
import { roomPage, roomCursor, type Invitation } from '@/features/rooms/data';
import { roomAction } from '@/features/rooms/actions';
import { RoomForm } from '@/features/rooms/room-form';
import { RoomMeta } from '@/features/rooms/room-meta';
import { Link } from '@/i18n/navigation';

export default async function RoomsPage({ searchParams }: PageProps<'/[locale]/rooms'>) {
  const { cursor, invites } = await searchParams;
  const [rooms, invitations, profile, locale, t, shell] = await Promise.all([
    roomPage<RoomSummary>('/rooms', roomCursor(cursor)),
    roomPage<Invitation>('/rooms/invitations', roomCursor(invites)),
    readProfile('/me'), getLocale(), getTranslations('rooms'), getTranslations('shell'),
  ]);
  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-title font-bold">{shell('destinations.rooms')}</h1>
        {profile && profile !== 'missing' && profile.tag === 'mentor' &&
          <Button asChild><Link href="/rooms/new"><Plus aria-hidden />{t('create')}</Link></Button>}
      </header>
      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,22rem)]">
        <section className="min-w-0 space-y-3" aria-labelledby="browse-rooms">
          <h2 id="browse-rooms" className="text-subheading font-semibold">{t('browse')}</h2>
          {!rooms ? <p role="alert">{t('loadError')}</p> : !rooms.items.length ? <p>{t('empty')}</p> : (
            <ul className="grid gap-3">
              {rooms.items.map((room) => (
                <li key={room.id}>
                  <Link href={`/rooms/${room.id}`} className="group flex min-h-11 min-w-0 items-center gap-3 rounded-lg border bg-surface p-4 hover:bg-surface-raised">
                    <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-accent text-accent-text"><Layers aria-hidden className="size-5" /></span>
                    <div className="grid min-w-0 flex-1 gap-2">
                      <h3 className="wrap-anywhere font-semibold">{room.name}</h3>
                      <RoomMeta room={room} />
                    </div>
                    <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            {cursor && <Button asChild variant="outline"><Link href="/rooms">{t('first')}</Link></Button>}
            {rooms?.nextCursor && <Button asChild variant="outline"><Link href={`/rooms?cursor=${rooms.nextCursor}`}>{t('next')}</Link></Button>}
          </div>
        </section>
        <aside className="grid min-w-0 gap-4">
          <section className={panel}>
            <h2 className="text-subheading font-semibold">{t('privateAccess')}</h2>
            <RoomForm action={roomAction.bind(null, locale, 'codeJoin', null, null)} label={t('joinWithCode')}>
              <label className="grid gap-1">{t('roomId')}<input name="roomId" required className={inputClass} /></label>
              <label className="grid gap-1">{t('code')}<input name="code" required autoComplete="off" className={inputClass} /></label>
            </RoomForm>
            <RoomForm action={roomAction.bind(null, locale, 'request', null, null)} label={t('request')} secondary>
              <label className="grid gap-1">{t('roomId')}<input name="roomId" required className={inputClass} /></label>
            </RoomForm>
          </section>
          <section id="room-invitations" className={panel}>
            <h2 id="room-invitations-heading" tabIndex={-1} className="text-subheading font-semibold">{t('invitations')}</h2>
            {!invitations ? <p role="alert">{t('loadError')}</p> : !invitations.items.length ? <p>{t('noInvitations')}</p> : (
              <ul className="grid gap-3">
                {invitations.items.map(({ id, roomId, room }) => (
                  <li key={id} className="min-w-0 space-y-2 border-t pt-3">
                    <p className="wrap-anywhere font-semibold">{room.name}</p>
                    <div className="flex flex-wrap gap-2">
                      <RoomForm action={roomAction.bind(null, locale, 'accept', roomId, id)} label={t('accept')} />
                      <RoomForm action={roomAction.bind(null, locale, 'decline', roomId, id)} label={t('decline')} focusTarget="room-invitations-heading" secondary />
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {invites && <Button asChild variant="outline"><Link href="/rooms#room-invitations">{t('first')}</Link></Button>}
            {invitations?.nextCursor && <Button asChild variant="outline"><Link href={`/rooms?invites=${invitations.nextCursor}#room-invitations`}>{t('next')}</Link></Button>}
          </section>
        </aside>
      </div>
    </div>
  );
}
