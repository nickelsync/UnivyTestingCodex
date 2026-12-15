export const sessionCookie = 'univy-auth';
export const recoveryCookie = 'univy-recovery';

export function authConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return { url, key, origin: new URL(process.env.WEB_ORIGIN ?? 'http://localhost:3000').origin };
}
