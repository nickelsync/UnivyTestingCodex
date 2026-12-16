import { peopleCandidatesQuerySchema } from '@univy/shared';
import { accountRequest } from '@/features/auth/api';

export async function GET(request: Request) {
  const query = peopleCandidatesQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return Response.json(null, { status: 400 });

  const params = new URLSearchParams({ limit: String(query.data.limit) });
  if (query.data.cursor) params.set('cursor', query.data.cursor);
  const response = await accountRequest(`/discovery/people?${params}`);
  return new Response(response?.ok ? response.body : null, {
    status: response?.status ?? 503,
    headers: { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' },
  });
}
