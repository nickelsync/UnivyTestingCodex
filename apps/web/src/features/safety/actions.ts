'use server';

import { canonicalIdSchema, userReportSchema } from '@univy/shared';
import { accountRequest } from '@/features/auth/api';

export async function submitSafety(action: 'block' | 'unblock' | 'unmatch' | 'report', id: string, reason: FormDataEntryValue | null) {
  const target = canonicalIdSchema.safeParse(id);
  if (!target.success) return 'failed';
  switch (action) {
    case 'block':
      return (await accountRequest('/blocks', { userId: target.data }))?.ok ? 'saved' : 'failed';
    case 'unblock':
      return (await accountRequest(`/blocks/${target.data}`, undefined, 'DELETE'))?.ok ? 'saved' : 'failed';
    case 'unmatch':
      return (await accountRequest(`/matches/${target.data}`, undefined, 'DELETE'))?.ok ? 'saved' : 'failed';
    case 'report': {
      const report = userReportSchema.safeParse({ targetId: target.data, targetKind: 'user', reason });
      if (!report.success) return 'invalidReason';
      return (await accountRequest('/reports', report.data))?.ok ? 'saved' : 'failed';
    }
    default:
      return 'failed';
  }
}
