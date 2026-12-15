import { defineConfig } from '@playwright/test';

const port = 3100;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './e2e',
  use: { baseURL, browserName: 'chromium' },
  webServer: {
    command: `pnpm --filter @univy/web start --hostname 127.0.0.1 --port ${port}`,
    url: baseURL,
  },
});
