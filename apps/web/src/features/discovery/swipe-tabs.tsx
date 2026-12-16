'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Tabs } from 'radix-ui';
import { buttonVariants } from '@/components/ui/button';
import { SwipeDeck } from './swipe-deck';
import { RoomSwipeDeck } from './room-swipe-deck';

export function SwipeTabs({ userId }: { userId: string }) {
  const t = useTranslations('discovery');
  const active = useSearchParams().get('tab') === 'rooms' ? 'rooms' : 'people';
  return (
    <Tabs.Root value={active} className="min-w-0 space-y-4" onValueChange={(value) => {
      const url = new URL(window.location.href);
      if (value === 'rooms') url.searchParams.set('tab', 'rooms');
      else url.searchParams.delete('tab');
      window.history.replaceState(null, '', url);
    }}>
      <Tabs.List aria-label={t('swipeCategories')} className="grid grid-cols-2 gap-1 rounded-lg border bg-surface p-1">
        <Tabs.Trigger value="people" className={buttonVariants({ variant: active === 'people' ? 'default' : 'ghost' })}>{t('peopleTab')}</Tabs.Trigger>
        <Tabs.Trigger value="rooms" className={buttonVariants({ variant: active === 'rooms' ? 'default' : 'ghost' })}>{t('roomsTab')}</Tabs.Trigger>
      </Tabs.List>
      <Tabs.Content value="people"><SwipeDeck /></Tabs.Content>
      <Tabs.Content value="rooms"><RoomSwipeDeck userId={userId} /></Tabs.Content>
    </Tabs.Root>
  );
}
