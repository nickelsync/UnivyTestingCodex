'use client';

import { APP_NAME } from '@univy/shared';
import { DoorOpen, House, Layers, MessageCircle, UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

const destinations = [
  { key: 'home', href: '/home', icon: House },
  { key: 'swipe', href: '/swipe', icon: Layers },
  { key: 'rooms', href: '/rooms', icon: DoorOpen },
  { key: 'chats', href: '/chats', icon: MessageCircle },
  { key: 'profile', href: '/profile', icon: UserRound },
] as const;

export function PrimaryNavigation() {
  const pathname = usePathname();
  const t = useTranslations('shell');

  return (
    <nav
      aria-label={t('primaryNavigation')}
      className="sticky bottom-0 z-10 col-start-1 row-start-3 border-t bg-surface px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:top-0 md:bottom-auto md:row-span-2 md:row-start-1 md:h-svh md:overflow-y-auto md:border-t-0 md:border-e md:p-2 desktop:px-3"
    >
      <div className="hidden min-h-12 items-center justify-center gap-3 md:mb-4 md:flex desktop:justify-start desktop:px-2">
        <span
          aria-hidden="true"
          className="grid size-8 shrink-0 place-items-center rounded-md border bg-surface-raised text-body font-extrabold tracking-tight"
        >
          {APP_NAME.charAt(0)}
        </span>
        <span className="hidden text-subheading font-bold tracking-tight desktop:inline">
          {APP_NAME}
        </span>
      </div>
      <ul className="grid grid-cols-5 gap-1 md:flex md:flex-col md:gap-2">
        {destinations.map(({ key, href, icon: Icon }) => {
          const isPage = pathname === href || (key === 'home' && pathname === '/');
          const isSection = pathname.startsWith(`${href}/`);
          const label = t(`destinations.${key}`);

          return (
            <li key={key} className="min-w-0">
              <Link
                href={href}
                aria-current={isPage ? 'page' : isSection ? 'location' : undefined}
                aria-label={label}
                title={label}
                className={cn(
                  'relative flex min-h-touch min-w-0 flex-col items-center justify-center gap-1 rounded-md px-1 py-2 text-center text-caption font-semibold',
                  'hover:bg-accent hover:text-accent-foreground motion-safe:transition-colors motion-safe:duration-150',
                  'md:flex-row md:gap-3 md:px-2 desktop:justify-start desktop:px-3 desktop:text-start desktop:text-label',
                  isPage || isSection
                    ? 'bg-accent text-accent-foreground before:absolute before:inset-s-1/2 before:top-0 before:h-0.5 before:w-5 before:-translate-x-1/2 before:rounded-full before:bg-current md:before:inset-s-0 md:before:top-1/2 md:before:h-5 md:before:w-0.5 md:before:translate-x-0 md:before:-translate-y-1/2'
                    : 'text-muted-foreground',
                )}
              >
                <Icon aria-hidden="true" className="size-5 shrink-0" />
                <span className="w-full min-w-0 wrap-anywhere md:hidden desktop:inline">
                  {label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
