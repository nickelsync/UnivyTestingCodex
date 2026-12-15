import { execSync } from 'node:child_process';

export function localSupabase() {
  try {
    const status = JSON.parse(execSync('pnpm exec supabase status -o json', {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    }));
    if (status.API_URL !== 'http://127.0.0.1:54321' || status.MAILPIT_URL !== 'http://127.0.0.1:54324' ||
      !status.PUBLISHABLE_KEY || !status.SERVICE_ROLE_KEY) throw new Error('Unexpected local endpoints');
    const database = new URL(status.DB_URL);
    if (database.protocol !== 'postgresql:' || database.hostname !== '127.0.0.1' ||
      database.port !== '54322' || database.pathname !== '/postgres') throw new Error('Unexpected local database');
    return {
      url: status.API_URL as string,
      mail: status.MAILPIT_URL as string,
      publicKey: status.PUBLISHABLE_KEY as string,
      adminKey: status.SERVICE_ROLE_KEY as string,
      database: database.href,
    };
  } catch {
    throw new Error('Browser tests require the Univy local Supabase stack. Run pnpm exec supabase start.');
  }
}
