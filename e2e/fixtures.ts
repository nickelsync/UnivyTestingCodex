import { expect, test as base, type BrowserContext } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { localSupabase } from './local-supabase';

type StorageState = Awaited<ReturnType<BrowserContext['storageState']>>;

export const test = base.extend<object, { verifiedState: StorageState }>({
  verifiedState: [async ({ browser }, use, workerInfo) => {
    const local = localSupabase();
    const email = `shell-${randomUUID()}@example.com`;
    const password = randomUUID();
    const created = await fetch(`${local.url}/auth/v1/admin/users`, {
      method: 'POST',
      headers: { apikey: local.adminKey, Authorization: `Bearer ${local.adminKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, email_confirm: true }),
    });
    expect(created.ok).toBe(true);
    const context = await browser.newContext({ baseURL: workerInfo.project.use.baseURL });
    try {
      const page = await context.newPage();
      await page.goto('/en/login');
      await page.getByLabel('Email').fill(email);
      await page.getByLabel('Password', { exact: true }).fill(password);
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
      await expect(page).toHaveURL(/\/en\/consent$/);
      await page.getByLabel('I accept the Terms of Service and Privacy Policy.').check();
      await page.getByLabel('I confirm that I am at least 17 years old.').check();
      await page.getByRole('button', { name: 'Continue' }).click();
      await expect(page).toHaveURL(/\/en\/onboarding$/);
      await page.getByLabel('Nickname', { exact: true }).fill('Shell tester');
      await page.getByRole('button', { name: 'Save and continue' }).click();
      await expect(page).toHaveURL(/\/en\/home$/);
      await use(await context.storageState());
    } finally {
      await context.close();
    }
  }, { scope: 'worker' }],
  storageState: async ({ verifiedState }, use) => use(verifiedState),
});

export { expect };
