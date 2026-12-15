import { defineConfig } from '@playwright/test';

const port = 3100;
// Match the hostname Next.js uses for loopback Proxy rewrites.
const hostname = 'localhost';
const baseURL = `http://${hostname}:${port}`;

export default defineConfig({
  testDir: './e2e',
  use: { baseURL, browserName: 'chromium' },
  webServer: {
    command: `pnpm --filter @univy/web start --hostname ${hostname} --port ${port}`,
    url: baseURL,
  },
});
