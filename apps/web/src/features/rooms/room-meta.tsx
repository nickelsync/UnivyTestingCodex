import type { RoomSummary } from '@univy/shared';
import { UsersRound } from 'lucide-react';
import { useTranslations } from 'next-intl';

export function RoomMeta({ room }: { room: RoomSummary }) {
  const t = useTranslations('rooms');
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 text-label text-muted-foreground">
      <span className="wrap-anywhere rounded-full bg-surface-raised px-2.5 py-1">{room.category}</span>
      <span>{t(room.level)}</span>
      <span>{t(room.visibility)}</span>
      <span className="inline-flex items-center gap-1.5"><UsersRound aria-hidden className="size-4" />{t('capacityUsed', { count: room.memberCount, capacity: room.capacity })}</span>
      {room.tags.map((tag, index) => <span key={index} className="wrap-anywhere rounded-full border px-2.5 py-1">{tag}</span>)}
    </div>
  );
}
