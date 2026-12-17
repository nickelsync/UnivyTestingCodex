import { canonicalIdSchema, type RoomChannelSummary, type RoomDetail, type RoomMemberSummary } from '@univy/shared';
import { getLocale, getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { Button } from '@/components/ui/button';
import { inputClass, panel } from '@/features/profile/profile-card';
import { roomAction } from '@/features/rooms/actions';
import { readRoom, roomCursor, roomPage, type JoinRequest } from '@/features/rooms/data';
import { RoomForm } from '@/features/rooms/room-form';
import { RoomMeta } from '@/features/rooms/room-meta';
import { RoomWorkspace } from '@/features/rooms/room-workspace';
import { Link } from '@/i18n/navigation';

export default async function RoomPage({ params, searchParams }: PageProps<'/[locale]/rooms/[id]'>) {
  const id = canonicalIdSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const [room, locale, t, query] = await Promise.all([readRoom(id.data), getLocale(), getTranslations('rooms'), searchParams]);
  if (room === 'missing') notFound();
  const href = `/rooms/${id.data}` as const;
  const cursor = roomCursor(query.cursor);
  const pending = room?.canManageAdmissions ? await roomPage<JoinRequest>(`${href}/join-requests`, roomCursor(cursor)) : null;

  return (
    <div className="grid min-w-0 gap-5">
      <Button asChild variant="outline" className="justify-self-start"><Link href="/rooms">{t('back')}</Link></Button>
      {!room ? <p role="alert">{t('loadError')}</p> : <>
        <header className={panel}>
          <h1 id="room-heading" tabIndex={-1} className="wrap-anywhere text-title font-bold">{room.name}</h1>
          <RoomMeta room={room} />
          {room.description && <p className="wrap-anywhere whitespace-pre-wrap">{room.description}</p>}
          {room.role ? (
            <div className="flex flex-wrap items-start gap-3">
              <p className="rounded-full bg-surface-raised px-3 py-2 text-label">{t(`role_${room.role}`)}</p>
              {room.role !== 'owner' && <RoomForm action={roomAction.bind(null, locale, 'leave', room.id, null)} label={t('leave')} secondary />}
            </div>
          ) : room.memberCount >= room.capacity ? <p role="status">{t('full')}</p>
            : <RoomForm action={roomAction.bind(null, locale, 'join', room.id, null)} label={t('join')} focusTarget="room-heading" />}
        </header>
        {room.role && (
          <Suspense fallback={<p role="status" className={panel}>{t('loading')}</p>}>
            <MemberWorkspace room={room} href={href} query={query} />
          </Suspense>
        )}
        {room.canManageAdmissions && <section id="admissions" className={panel}>
          <h2 className="text-subheading font-semibold">{t('manage')}</h2>
          <label className="grid gap-1">{t('roomId')}<input className={inputClass} readOnly value={room.id} /></label>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <RoomForm action={roomAction.bind(null, locale, 'shareCode', room.id, null)} label={t('shareCode')} secondary />
            <RoomForm action={roomAction.bind(null, locale, 'invite', room.id, null)} label={t('sendInvite')} secondary>
              <label className="grid gap-1">{t('userId')}<input name="userId" required className={inputClass} /></label>
            </RoomForm>
          </div>
          <h3 id="room-join-requests-heading" tabIndex={-1} className="font-semibold">{t('joinRequests')}</h3>
          {!pending ? <p role="alert">{t('loadError')}</p> : !pending.items.length ? <p>{t('noRequests')}</p> : (
            <ul className="grid gap-3">
              {pending.items.map((request) => <li key={request.id} className="space-y-2 border-t pt-3">
                <p className="wrap-anywhere">{t('requester', { id: request.requesterId })}</p>
                <div className="flex flex-wrap gap-2">
                  <RoomForm action={roomAction.bind(null, locale, 'approve', room.id, request.id)} label={t('approve')} focusTarget="room-join-requests-heading" />
                  <RoomForm action={roomAction.bind(null, locale, 'reject', room.id, request.id)} label={t('reject')} focusTarget="room-join-requests-heading" secondary />
                </div>
              </li>)}
            </ul>
          )}
          {cursor && <Button variant="outline" asChild><Link href={`${href}#admissions`}>{t('first')}</Link></Button>}
          {pending?.nextCursor && <Button variant="outline" asChild><Link href={`${href}?cursor=${pending.nextCursor}#admissions`}>{t('next')}</Link></Button>}
        </section>}
      </>}
    </div>
  );
}

async function MemberWorkspace({ room, href, query }: {
  room: RoomDetail;
  href: `/rooms/${string}`;
  query: Awaited<PageProps<'/[locale]/rooms/[id]'>['searchParams']>;
}) {
  const channel = roomCursor(query.channel);
  const channelPage = roomCursor(query.channelPage);
  const memberPage = roomCursor(query.memberPage);
  const [channels, members] = await Promise.all([
    roomPage<RoomChannelSummary>(`${href}/channels`, channelPage),
    roomPage<RoomMemberSummary>(`${href}/members`, memberPage),
  ]);
  const selected = room.channels.find(({ id }) => id === channel)?.id
    ?? room.channels.find(({ name }) => name === 'general')?.id
    ?? channels?.items[0]?.id;
  return <RoomWorkspace href={href} selected={selected} channels={channels} members={members}
    query={{ channel: selected, channelPage, memberPage, cursor: roomCursor(query.cursor) }} />;
}
