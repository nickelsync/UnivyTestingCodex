import { Hash, UsersRound } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import type { CursorPage, RoomChannelSummary, RoomMemberSummary } from '@univy/shared';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { RoomAreaTabs, RoomPageLink } from './room-area-tabs';

type WorkspaceQuery = Partial<Record<'channel' | 'channelPage' | 'memberPage' | 'cursor', string>>;

export async function RoomWorkspace({ href, query, selected, channels, members }: {
  href: string;
  query: WorkspaceQuery;
  selected?: string;
  channels: CursorPage<RoomChannelSummary> | null;
  members: CursorPage<RoomMemberSummary> | null;
}) {
  const t = await getTranslations('rooms');
  function link(update: WorkspaceQuery, hash: string) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...query, ...update })) if (value) params.set(key, value);
    return `${href}${params.size ? `?${params}` : ''}#${hash}`;
  }

  return (
    <div className="grid min-w-0 items-start gap-4 md:grid-cols-[minmax(9rem,1fr)_minmax(0,2fr)] desktop:grid-cols-[minmax(10rem,1fr)_minmax(0,2.2fr)_minmax(11rem,1fr)]">
      <nav id="room-channels" aria-labelledby="room-channels-heading" className="grid min-w-0 gap-3 rounded-lg border bg-surface p-3">
        <h2 id="room-channels-heading" className="flex items-center gap-2 px-1 text-subheading font-semibold"><Hash size={18} aria-hidden />{t('channels')}</h2>
        {!channels ? <p role="alert">{t('loadError')}</p> : !channels.items.length ? <p>{t('noChannels')}</p> : (
          <ul className="grid min-w-0 gap-1">
            {channels.items.map(({ id, name }) => (
              <li className="min-w-0" key={id}>
                <Link href={link({ channel: id }, 'room-discussion')} aria-current={selected === id ? 'true' : undefined}
                  className={buttonVariants({ variant: selected === id ? 'secondary' : 'ghost', className: 'w-full min-w-0 justify-start px-2 text-start font-mono wrap-anywhere' })}>
                  <span className="min-w-0">#{name}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {query.channelPage && <RoomPageLink pathname={href} query={{ ...query, channelPage: undefined }} hash="room-channels" label={t('first')} />}
        {channels?.nextCursor && <RoomPageLink pathname={href} query={{ ...query, channelPage: channels.nextCursor }} hash="room-channels" label={t('next')} />}
      </nav>
      <div className="min-w-0" id="room-discussion" tabIndex={-1}><RoomAreaTabs hasChannel={Boolean(selected)} /></div>
      <aside id="room-members" aria-labelledby="room-members-heading" className="grid min-w-0 gap-3 rounded-lg border bg-surface p-3">
        <h2 id="room-members-heading" className="flex items-center gap-2 px-1 text-subheading font-semibold"><UsersRound size={18} aria-hidden />{t('members')}</h2>
        {!members ? <p role="alert">{t('loadError')}</p> : !members.items.length ? <p>{t('noMembers')}</p> : (
          <ul className="grid min-w-0 gap-2">
            {members.items.map(({ userId, nickname, role }) => (
              <li key={userId} className="grid min-w-0 gap-0.5 rounded-md bg-background px-3 py-2">
                <span className="wrap-anywhere font-semibold">{nickname ?? t('unnamedMember')}</span>
                <span className="text-label text-muted-foreground">{t(`role_${role}`)}</span>
              </li>
            ))}
          </ul>
        )}
        {query.memberPage && <RoomPageLink pathname={href} query={{ ...query, memberPage: undefined }} hash="room-members" label={t('first')} />}
        {members?.nextCursor && <RoomPageLink pathname={href} query={{ ...query, memberPage: members.nextCursor }} hash="room-members" label={t('next')} />}
      </aside>
    </div>
  );
}

