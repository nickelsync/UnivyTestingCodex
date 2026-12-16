import { defineConfig } from '@playwright/test';
import { localSupabase } from './e2e/local-supabase';

const port = 3100;
// Match the hostname Next.js uses for loopback Proxy rewrites.
const hostname = 'localhost';
const baseURL = `http://${hostname}:${port}`;
const apiPort = 3101;
const apiOrigin = `http://${hostname}:${apiPort}`;
const supabase = localSupabase();

export default defineConfig({
  testDir: './e2e',
  metadata: { apiOrigin },
  use: { baseURL, browserName: 'chromium' },
  webServer: [{
    command: 'pnpm --filter @univy/api db:migrate && pnpm --filter @univy/api start',
    url: `${apiOrigin}/openapi.json`,
    env: {
      NODE_ENV: 'test',
      API_PORT: String(apiPort),
      WEB_ORIGIN: baseURL,
      SUPABASE_URL: supabase.url,
      SUPABASE_PUBLISHABLE_KEY: supabase.publicKey,
      SUPABASE_SECRET_KEY: supabase.adminKey,
      DATABASE_URL: supabase.database,
      DIRECT_URL: supabase.database,
    },
  }, {
    command: `pnpm --filter @univy/web start --hostname ${hostname} --port ${port}`,
    url: baseURL,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: supabase.url,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: supabase.publicKey,
      WEB_ORIGIN: baseURL,
      API_ORIGIN: apiOrigin,
    },
  }],
});
