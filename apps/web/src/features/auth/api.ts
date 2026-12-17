import 'server-only';
import { authClient } from './server';

type AccountPath = '/me/consent' | '/me/onboarding' | '/me' | '/me/preferences' | '/uploads/avatar'
  | `/users/${string}` | `/discovery/${'people' | 'rooms'}?${string}` | '/swipes'
  | '/blocks' | '/reports' | `/blocks/${string}` | `/matches/${string}` | `/${'matches' | 'blocks'}?${string}`
  | '/rooms' | `/rooms?${string}` | `/rooms/${string}`
  | `/search/${'users' | 'rooms'}?${string}` | '/search/rooms/code';

export async function accountRequest(
  path: AccountPath, body?: object, method = body ? 'POST' : 'GET',
) {
  const client = await authClient();
  const result = await client?.auth.getSession();
  const token = result?.data.session?.access_token;
  if (!token) return null;

  try {
    const multipart = body instanceof FormData;
    return await fetch(new URL(path, process.env.API_ORIGIN ?? 'http://localhost:3001'), {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(method === 'GET' ? 5000 : 35000),
      method,
      headers: { Authorization: `Bearer ${token}`, ...(multipart ? {} : { 'Content-Type': 'application/json' }) },
      body: multipart ? body : body ? JSON.stringify(body) : undefined,
    });
  } catch {
    return null;
  }
}
