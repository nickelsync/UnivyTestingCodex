import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { authConfig, sessionCookie } from './config';

export async function authClient({ writable = false } = {}) {
  // Keep session-dependent pages dynamic even when auth is configured only at runtime.
  const jar = await cookies();
  const config = authConfig();
  if (!config) return null;
  return createServerClient(config.url, config.key, {
    cookieOptions: { name: sessionCookie, httpOnly: true, secure: config.origin.startsWith('https:') },
    cookies: {
      getAll: () => jar.getAll(),
      setAll(values) {
        if (writable) for (const { name, value, options } of values) jar.set(name, value, options);
      },
    },
  });
}
