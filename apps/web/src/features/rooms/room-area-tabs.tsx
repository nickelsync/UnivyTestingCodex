'use client';

import { BookOpen, LibraryBig, MessageSquare } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Tabs } from 'radix-ui';
import { Button, buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { useOnline } from '@/lib/use-online';

const areas = [
  { id: 'discussion', icon: MessageSquare, empty: 'noMessages' },
  { id: 'practice', icon: BookOpen, empty: 'noPractice' },
  { id: 'resources', icon: LibraryBig, empty: 'noResources' },
] as const;

export function RoomPageLink({ pathname, query, hash, label }: {
  pathname: string;
  query: Record<string, string | undefined>;
  hash: string;
  label: string;
}) {
  const area = useSearchParams().get('area');
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value) params.set(key, value);
  if (area === 'practice' || area === 'resources') params.set('area', area);
  const href = `${pathname}${params.size ? `?${params}` : ''}#${hash}`;
  return <Button asChild variant="outline" size="sm" className="justify-self-start text-start"><Link href={href}>{label}</Link></Button>;
}

export function RoomAreaTabs({ hasChannel }: { hasChannel: boolean }) {
  const t = useTranslations('rooms');
  const online = useOnline();
  const requested = useSearchParams().get('area');
  const active = areas.find(({ id }) => id === requested)?.id ?? 'discussion';

  return (
    <Tabs.Root value={active} onValueChange={(value) => {
      const url = new URL(window.location.href);
      if (value === 'discussion') url.searchParams.delete('area');
      else url.searchParams.set('area', value);
      window.history.replaceState(null, '', url);
    }} className="min-w-0 overflow-hidden rounded-lg border bg-surface">
      <Tabs.List aria-label={t('areas')} className="grid grid-cols-3 gap-1 border-b bg-background p-1">
        {areas.map(({ id, icon: Icon }) => (
          <Tabs.Trigger key={id} value={id} className={buttonVariants({
            variant: active === id ? 'default' : 'ghost', className: 'min-w-0 flex-col gap-1 px-1 text-center wrap-anywhere sm:flex-row',
          })}>
            <Icon aria-hidden />
            <span className="min-w-0">{t(id)}</span>
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      <div role="status" className={online ? 'sr-only' : 'border-b p-3 text-label'}>{!online && t('offline')}</div>
      {areas.map(({ id, empty, icon: Icon }) => (
        <Tabs.Content key={id} value={id} className="min-h-56 p-5">
          <div className="grid justify-items-center gap-3 py-8 text-center">
            <span className="grid size-11 place-items-center rounded-md bg-surface-raised"><Icon size={22} aria-hidden /></span>
            <h2 className="text-subheading font-semibold">{t(id)}</h2>
            <p className="text-label text-muted-foreground">{t(id === 'discussion' && !hasChannel ? 'noChannels' : empty)}</p>
          </div>
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}
