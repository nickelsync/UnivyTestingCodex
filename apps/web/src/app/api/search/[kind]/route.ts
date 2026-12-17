import { roomSearchQuerySchema, userSearchQuerySchema } from '@univy/shared';
import { accountRequest } from '@/features/auth/api';

export async function GET(request: Request, { params }: RouteContext<'/api/search/[kind]'>) {
  const { kind } = await params;
  if (kind !== 'users' && kind !== 'rooms') return new Response(null, { status: 404 });

  const raw = new URL(request.url).searchParams;
  const schema = kind === 'rooms' ? roomSearchQuerySchema : userSearchQuerySchema;
  const query = schema.safeParse(Object.fromEntries(raw));
  if (!query.success) return new Response(null, { status: 400 });

  const response = await accountRequest(`/search/${kind}?${raw}`);
  return new Response(response?.ok ? response.body : null, {
    status: response?.status ?? 503,
    headers: { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' },
  });
}
