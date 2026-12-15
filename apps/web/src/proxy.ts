import createMiddleware from 'next-intl/middleware';
import { createServerClient } from '@supabase/ssr';
import type { NextRequest } from 'next/server';
import { routing } from '@/i18n/routing';
import { authConfig, sessionCookie } from '@/features/auth/config';

const route = createMiddleware(routing);

export default async function proxy(request: NextRequest) {
  let response = route(request);
  const auth = authConfig();
  if (!auth || !response.ok || !request.cookies.getAll().some(({ name }) =>
    name === sessionCookie || name.startsWith(`${sessionCookie}.`))) return response;

  const supabase = createServerClient(auth.url, auth.key, {
    cookieOptions: { name: sessionCookie, httpOnly: true, secure: auth.origin.startsWith('https:') },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values, headers) {
        for (const { name, value } of values) request.cookies.set(name, value);
        response = route(request);
        for (const { name, value, options } of values) response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers ?? {})) response.headers.set(name, value);
      },
    },
  });
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  // Keep the locale available when an explicitly English URL contains a dot.
  matcher: ['/((?!api|_next|.*\\..*).*)', '/en/:path*'],
};
