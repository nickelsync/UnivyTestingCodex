import type { RoomSummary } from '@univy/shared';
import { ChevronRight, Layers } from 'lucide-react';
import { RoomMeta } from '@/features/rooms/room-meta';
import { Link } from '@/i18n/navigation';

export function RoomCard({ room }: { room: RoomSummary }) {
  return (
    <Link href={`/rooms/${room.id}`} className="group flex h-full min-h-touch min-w-0 items-start gap-3 rounded-lg border bg-surface p-4 hover:bg-surface-raised">
      <span className="grid size-10 shrink-0 place-items-center rounded-md bg-accent text-accent-text">
        <Layers aria-hidden className="size-5" />
      </span>
      <div className="grid min-w-0 flex-1 gap-2">
        <h3 className="wrap-anywhere font-semibold">{room.name}</h3>
        <RoomMeta room={room} />
      </div>
      <ChevronRight aria-hidden className="mt-2 size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
    </Link>
  );
}
