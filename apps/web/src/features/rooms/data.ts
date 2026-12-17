import 'server-only';
import { canonicalIdSchema, type CursorPage, type RoomChannelSummary, type RoomDetail, type RoomMemberSummary, type RoomSummary } from '@univy/shared';
import { accountRequest } from '@/features/auth/api';

export type Invitation = { id: string; roomId: string; room: { name: string } };
export type JoinRequest = { id: string; requesterId: string };

export function roomCursor(value: unknown) {
  return canonicalIdSchema.safeParse(value).data;
}

export async function roomPage<T extends RoomSummary | Invitation | JoinRequest | RoomChannelSummary | RoomMemberSummary>(
  endpoint: '/rooms' | '/rooms/invitations' | `/rooms/${string}/${'join-requests' | 'channels' | 'members'}`, cursor?: string,
): Promise<CursorPage<T> | null> {
  const query = new URLSearchParams({ limit: '12' });
  if (cursor) query.set('cursor', cursor);
  const response = await accountRequest(`${endpoint}?${query}`);
  return response?.ok ? response.json().catch(() => null) : null;
}

export async function readRoom(id: string): Promise<RoomDetail | 'missing' | null> {
  const response = await accountRequest(`/rooms/${id}/detail`);
  if (response?.status === 404) return 'missing';
  return response?.ok ? response.json().catch(() => null) : null;
}
