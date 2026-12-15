import 'server-only';
import { authClient } from './server';

export async function accountRequest(path: '/me/consent' | '/me/onboarding', body?: object) {
  const client = await authClient();
  const result = await client?.auth.getSession();
  const token = result?.data.session?.access_token;
  if (!token) return null;

  try {
    return await fetch(new URL(path, process.env.API_ORIGIN ?? 'http://localhost:3001'), {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    return null;
  }
}
