import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { localSupabase } from './local-supabase';

async function mailLink(email: string, type: 'signup' | 'recovery') {
  const { mail, url } = localSupabase();
  let target: string | undefined;
  await expect.poll(async () => {
    const query = new URL('/api/v1/search', mail);
    query.searchParams.set('query', `to:${email}`);
    const inbox = await (await fetch(query)).json();
    for (const message of inbox.messages ?? []) {
      const detail = await (await fetch(`${mail}/api/v1/message/${message.ID}`)).json();
      const links = String(detail.Text ?? '').match(/https?:\/\/[^\s<>\])]+/g) ?? [];
      target = links.find((link) => {
        const candidate = new URL(link);
        return candidate.origin === url && candidate.pathname === '/auth/v1/verify' && candidate.searchParams.get('type') === type;
      });
      if (target) break;
    }
    return Boolean(target);
  }, { timeout: 15_000 }).toBe(true);
  if (!target) throw new Error('Expected a local Supabase email link');
  return target;
}

test('registers, requires consent on the web and API, and preserves access after password recovery', async ({ page }, testInfo) => {
  const email = `auth-${randomUUID()}@example.com`;
  const initialPassword = randomUUID();
  const newPassword = randomUUID();
  await page.goto('/en/home');
  await expect(page).toHaveURL(/\/en\/login$/);
  await expect(page.getByRole('link', { name: 'Register' })).toHaveAttribute('href', '/en/register');
  await page.goto('/en/register');
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text');
  await page.getByLabel('Password', { exact: true }).fill(initialPassword);
  await page.getByLabel('Confirm password').fill('Does not match');
  await page.getByLabel('Email').pressSequentially(email);
  await expect(page.getByLabel('Email')).toHaveValue(email);
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByText('The passwords must match.', { exact: true })).toBeVisible();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(initialPassword);
  await page.getByLabel('Confirm password').fill(initialPassword);
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByRole('status')).toContainText('verification link');

  await page.goto('/en/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(initialPassword);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Verify your email before signing in.', { exact: true })).toBeVisible();
  await page.goto(await mailLink(email, 'signup'));
  const cookies = await page.context().cookies();
  expect(cookies.some(({ name, httpOnly }) => httpOnly && /^univy-auth(?:\.\d+)?$/.test(name)),
    'Email verification should establish an HTTP-only session').toBe(true);
  const consent = await page.request.get('/en/consent', { maxRedirects: 0 });
  expect(consent.status(), 'A verified session should be able to load the consent page').toBe(200);
  await expect(page).toHaveURL(/\/en\/consent$/);
  await page.goto('/en/home');
  await expect(page).toHaveURL(/\/en\/consent$/);

  const { apiOrigin } = testInfo.config.metadata;
  if (typeof apiOrigin !== 'string') throw new Error('Expected the local NestJS API origin');
  const { url, publicKey } = localSupabase();
  const signIn = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: publicKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: initialPassword }),
  });
  expect(signIn.status).toBe(200);
  const { access_token: token } = await signIn.json();
  if (typeof token !== 'string') throw new Error('Supabase did not issue a test access token');
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const onboardingApi = new URL('/me/onboarding', apiOrigin);
  const readBefore = await fetch(onboardingApi, { headers });
  expect(readBefore.status).toBe(403);
  expect(await readBefore.json()).toMatchObject({ code: 'CONSENT_REQUIRED' });
  const writeBefore = await fetch(onboardingApi, {
    method: 'POST',
    headers,
    body: JSON.stringify({ intent: 'skip' }),
  });
  expect(writeBefore.status).toBe(403);
  expect(await writeBefore.json()).toMatchObject({ code: 'CONSENT_REQUIRED' });

  await page.getByRole('link', { name: 'Terms of Service' }).click();
  await expect(page.getByRole('heading', { name: 'Service and eligibility' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to consent' }).click();
  await page.getByRole('link', { name: 'Privacy Policy' }).click();
  await expect(page.getByRole('heading', { name: 'Account and profile' })).toBeVisible();
  await page.goto('/privacy');
  await expect(page.getByRole('heading', { name: 'Kebijakan Privasi' })).toBeVisible();
  await page.goto('/terms');
  await expect(page.getByRole('heading', { name: 'Ketentuan Layanan' })).toBeVisible();
  await page.goto('/en/consent');
  await page.setViewportSize({ width: 360, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  const documents = page.getByLabel('I accept the Terms of Service and Privacy Policy.');
  const age = page.getByLabel('I confirm that I am at least 17 years old.');
  await expect(documents).not.toBeChecked();
  await expect(age).not.toBeChecked();
  await documents.focus();
  await page.keyboard.press('Space');
  await expect(documents).toBeChecked();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/\/en\/consent$/);
  await age.check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/\/en\/onboarding$/);
  const readAfter = await fetch(onboardingApi, { headers });
  expect(readAfter.status).toBe(200);
  expect(await readAfter.json()).toEqual({ status: 'new' });
  await page.goto('/onboarding');
  await expect(page.getByRole('heading', { name: 'Siapkan profilmu' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await page.getByRole('button', { name: 'Lewati dulu' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/home$/);
  const readAfterSkip = await fetch(onboardingApi, { headers });
  expect(readAfterSkip.status).toBe(200);
  expect(await readAfterSkip.json()).toEqual({ status: 'skipped' });
  await page.goto('/en/home');
  await expect(page).toHaveURL(/\/en\/home$/);
  await page.goto('/en/chats');
  await expect(page).toHaveURL(/\/en\/onboarding$/);
  await page.goto('/en/swipe');
  await expect(page).toHaveURL(/\/en\/onboarding$/);
  await page.getByLabel('Nickname', { exact: true }).fill('ab');
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText('3 to 30 characters');
  await page.getByLabel('Nickname', { exact: true }).fill('New Mentor');
  await page.getByRole('radio', { name: 'Mentor' }).check();
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(page).toHaveURL(/\/en\/home$/);
  await page.goto('/en/swipe');
  await expect(page.getByRole('heading', { name: 'Swipe', exact: true })).toBeVisible();
  await page.goto('/en/profile');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/en\/login$/);
  await page.goto('/en/home');
  await expect(page).toHaveURL(/\/en\/login$/);

  await expect(page.getByRole('link', { name: 'Forgot your password?' })).toHaveAttribute('href', '/en/reset-password');
  await page.goto('/en/reset-password');
  await page.getByLabel('Email').pressSequentially(email);
  await expect(page.getByLabel('Email')).toHaveValue(email);
  await page.getByRole('button', { name: 'Send recovery link' }).click();
  await expect(page.getByRole('status')).toContainText('recovery link');
  await page.goto(await mailLink(email, 'recovery'));
  await expect(page).toHaveURL(/\/en\/update-password$/);
  await page.getByLabel('Password', { exact: true }).fill(newPassword);
  await page.getByLabel('Confirm password').fill(newPassword);
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByRole('status')).toContainText('Password updated');

  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(initialPassword);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('The email or password is incorrect.', { exact: true })).toBeVisible();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(newPassword);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/en\/home$/);
});
