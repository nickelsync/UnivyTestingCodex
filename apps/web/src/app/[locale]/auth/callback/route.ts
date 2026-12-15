import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { hasLocale } from 'next-intl';
import { getPathname } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { authConfig, recoveryCookie } from '@/features/auth/config';
import { authClient } from '@/features/auth/server';

export async function GET(request: NextRequest, { params }: RouteContext<'/[locale]/auth/callback'>) {
  const { locale: segment } = await params;
  const locale = hasLocale(routing.locales, segment) ? segment : routing.defaultLocale;
  const origin = authConfig()?.origin ?? request.nextUrl.origin;
  const login = getPathname({ href: '/login', locale });
  const code = request.nextUrl.searchParams.get('code');
  const supabase = await authClient({ writable: true });
  if (!code || !supabase) return NextResponse.redirect(new URL(`${login}?notice=invalid-link`, origin));

  const flowId = request.nextUrl.searchParams.get('sb_flow_id');
  const { data, error } = await supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
  if (error || !data.user?.email_confirmed_at) {
    return NextResponse.redirect(new URL(`${login}?notice=invalid-link`, origin));
  }

  const jar = await cookies();
  if ('redirectType' in data && data.redirectType === 'recovery') {
    jar.set(recoveryCookie, data.user.id, {
      path: '/', httpOnly: true, sameSite: 'lax', secure: origin.startsWith('https:'), maxAge: 600,
    });
    return NextResponse.redirect(new URL(getPathname({ href: '/update-password', locale }), origin));
  }
  jar.delete(recoveryCookie);
  return NextResponse.redirect(new URL(getPathname({ href: '/home', locale }), origin));
}
