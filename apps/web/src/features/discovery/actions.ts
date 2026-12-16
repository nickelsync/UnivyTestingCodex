'use server';

import { peopleSwipeSchema, type PeopleSwipeResult } from '@univy/shared';
import { accountRequest } from '@/features/auth/api';

export async function recordSwipe(input: unknown): Promise<PeopleSwipeResult | 'gone' | 'failed'> {
  const parsed = peopleSwipeSchema.safeParse(input);
  if (!parsed.success) return 'failed';
  const response = await accountRequest('/swipes', parsed.data);
  if (response?.status === 404 || response?.status === 409) return 'gone';
  if (!response?.ok) return 'failed';
  const result = await response.json().catch(() => null);
  if (!result || (result.matchId !== null && typeof result.matchId !== 'string')) return 'failed';
  return { matchId: result.matchId };
}
