import { roomCodeLookupSchema } from '@univy/shared';
import { accountRequest } from '@/features/auth/api';

export async function POST(request: Request) {
  const contentType = request.headers.get('content-type')?.split(';')[0];
  if (contentType !== 'application/json') return new Response(null, { status: 415 });
  const input = roomCodeLookupSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return new Response(null, { status: 400 });

  const response = await accountRequest('/search/rooms/code', input.data);
  return new Response(response?.ok ? response.body : null, {
    status: response?.status ?? 503,
    headers: { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' },
  });
}
