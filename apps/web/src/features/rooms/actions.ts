'use server';

import { canonicalIdSchema, createRoomSchema, roomCodeSchema } from '@univy/shared';
import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { hasLocale } from 'next-intl';
import { accountRequest } from '@/features/auth/api';
import { getPathname } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';

type Action = 'join' | 'codeJoin' | 'accept' | 'decline' | 'request' | 'leave' | 'shareCode' | 'invite' | 'approve' | 'reject';
type Notice = 'failed' | 'invalid' | 'full' | 'unavailable' | 'mentorOnly' | 'transfer' | 'requested' | 'saved';
type Result = { notice: Notice } | { code: string };

function localeOf(locale: string) {
  return hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
}

async function failure(response: Response | null): Promise<Result> {
  if (response?.status === 404) return { notice: 'unavailable' };
  const payload = await response?.json().catch(() => null);
  switch (payload?.code) {
    case 'ROOM_FULL': return { notice: 'full' };
    case 'MENTOR_REQUIRED': return { notice: 'mentorOnly' };
    case 'ROOM_OWNERSHIP_TRANSFER_REQUIRED': return { notice: 'transfer' };
    case 'VALIDATION_ERROR': return { notice: 'invalid' };
    default: return { notice: 'failed' };
  }
}

export async function createRoom(locale: string, form: FormData): Promise<Result> {
  const tags = form.get('tags');
  const capacity = form.get('capacity');
  const input = createRoomSchema.safeParse({
    name: form.get('name'), description: form.get('description'), category: form.get('category'),
    tags: typeof tags === 'string' ? tags.split(',').map((tag) => tag.trim()).filter(Boolean) : [],
    capacity: typeof capacity === 'string' && capacity !== '' ? Number(capacity) : undefined,
    visibility: form.get('visibility'), level: form.get('level'),
  });
  if (!input.success) return { notice: 'invalid' };
  const response = await accountRequest('/rooms', input.data);
  if (!response?.ok) return failure(response);
  const id = canonicalIdSchema.safeParse((await response.json().catch(() => null))?.id);
  if (!id.success) return { notice: 'failed' };
  redirect(getPathname({ locale: localeOf(locale), href: `/rooms/${id.data}` }));
}

export async function roomAction(locale: string, action: Action, roomId: string | null, itemId: string | null, form: FormData): Promise<Result> {
  const room = canonicalIdSchema.safeParse(roomId ?? form.get('roomId'));
  if (!room.success) return { notice: 'invalid' };
  const path = `/rooms/${room.data}` as const;
  const item = canonicalIdSchema.safeParse(itemId);
  let response: Response | null;
  switch (action) {
    case 'join': response = await accountRequest(`${path}/join`, {}); break;
    case 'codeJoin': {
      const code = roomCodeSchema.safeParse(form.get('code'));
      if (!code.success) return { notice: 'invalid' };
      response = await accountRequest(`${path}/join`, { code: code.data }); break;
    }
    case 'accept':
    case 'decline':
      if (!item.success) return { notice: 'invalid' };
      response = action === 'accept' ? await accountRequest(`${path}/join`, { inviteId: item.data })
        : await accountRequest(`${path}/invitations/${item.data}`, { decision: 'declined' }, 'PATCH'); break;
    case 'request': response = await accountRequest(`${path}/join-requests`, {}); break;
    case 'leave': response = await accountRequest(`${path}/members/me`, undefined, 'DELETE'); break;
    case 'shareCode': {
      response = await accountRequest(`${path}/codes`, {});
      if (!response?.ok) return failure(response);
      const code = roomCodeSchema.safeParse((await response.json().catch(() => null))?.code);
      return code.success ? { code: code.data } : { notice: 'failed' };
    }
    case 'invite': {
      const user = canonicalIdSchema.safeParse(form.get('userId'));
      if (!user.success) return { notice: 'invalid' };
      response = await accountRequest(`${path}/invitations`, { userId: user.data }); break;
    }
    case 'approve':
    case 'reject':
      if (!item.success) return { notice: 'invalid' };
      response = await accountRequest(`${path}/join-requests/${item.data}`, {
        decision: action === 'approve' ? 'approved' : 'rejected',
      }, 'PATCH'); break;
    default: return { notice: 'invalid' };
  }
  if (!response?.ok) return failure(response);
  if (action === 'accept' || action === 'codeJoin') redirect(getPathname({ locale: localeOf(locale), href: path }));
  if (action === 'leave') redirect(getPathname({ locale: localeOf(locale), href: '/rooms' }));
  if (action === 'join' || action === 'approve' || action === 'reject' || action === 'decline') refresh();
  return { notice: action === 'request' ? 'requested' : 'saved' };
}
