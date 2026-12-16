import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { privacyVersion, termsVersion, type PeopleCandidatesPage } from '../packages/shared/src';
import { localSupabase } from './local-supabase';

function swipeAccounts(apiOrigin: unknown) {
  const { url, publicKey, adminKey } = localSupabase();
  if (typeof apiOrigin !== 'string') throw new Error('Expected the local API origin');
  const origin = new URL(apiOrigin);
  const adminHeaders = { apikey: adminKey, Authorization: `Bearer ${adminKey}`, 'Content-Type': 'application/json' };
  const ids: string[] = [];

  async function api(path: string, token: string, method: string, body?: object) {
    return fetch(new URL(path, origin), {
      method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
  }

  async function account(nickname: string) {
    const email = `swipe-${randomUUID()}@example.com`;
    const password = randomUUID();
    const created = await fetch(`${url}/auth/v1/admin/users`, {
      method: 'POST', headers: adminHeaders, body: JSON.stringify({ email, password, email_confirm: true }),
    });
    expect(created.ok).toBe(true);
    const { id } = await created.json();
    ids.push(id);
    const signedIn = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: 'POST', headers: { apikey: publicKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
    });
    expect(signedIn.ok).toBe(true);
    const { access_token: token } = await signedIn.json();
    expect((await api('/me/consent', token, 'POST', { termsVersion, privacyVersion, acceptDocuments: true, confirmAge: true })).status).toBe(204);
    expect((await api('/me', token, 'PATCH', { nickname, bio: 'I study in the evenings.' })).ok).toBe(true);
    expect((await api('/me/preferences', token, 'PATCH', { discoverable: true })).ok).toBe(true);
    return { id, token, email, password, nickname };
  }

  return {
    account, api,
    async cleanup() {
      await Promise.all(ids.map((id) => fetch(`${url}/auth/v1/admin/users/${id}`, { method: 'DELETE', headers: adminHeaders })));
    },
  };
}

async function signIn(page: import('@playwright/test').Page, user: { email: string; password: string }) {
  await page.goto('/en/login');
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill(user.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/en\/home$/);
}

test('swipes with the keyboard, touch and buttons, then announces a mutual match', async ({ page }, testInfo) => {
  const { account, api, cleanup } = swipeAccounts(testInfo.config.metadata.apiOrigin);
  try {
    const viewer = await account('Swipe viewer');
    const candidates = [await account('Swipe learner'), await account('Swipe reader'), await account('Swipe mentor')];
    candidates.sort((a, b) => a.id.localeCompare(b.id));
    const [first, second, last] = candidates;
    expect((await api('/swipes', last.token, 'POST', { targetId: viewer.id, decision: 'like' })).ok).toBe(true);

    // Limit the assertion to this test's candidates on a shared local stack.
    const candidatesRoute = async (route: import('@playwright/test').Route) => {
      const target = new URL(route.request().url());
      target.searchParams.set('limit', '100');
      const response = await route.fetch({ url: target.href });
      const data: PeopleCandidatesPage = await response.json();
      await route.fulfill({ response, json: { ...data, items: data.items.filter(({ id }) => candidates.some((item) => item.id === id)) } });
    };
    await page.route('**/api/discovery/people?*', candidatesRoute);
    await page.route('**/api/discovery/people?*', (route) => route.fulfill({ status: 503 }), { times: 1 });
    await page.setViewportSize({ width: 360, height: 800 });
    await signIn(page, viewer);
    await page.goto('/en/swipe');

    const deck = page.getByRole('region', { name: 'People to study with' });
    await expect(deck.getByRole('alert')).toHaveText('Profiles could not be loaded.');
    await deck.getByRole('button', { name: 'Try again' }).click();
    await expect(deck.getByRole('heading', { name: first.nickname })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    await page.context().setOffline(true);
    await expect(deck.getByText('You’re offline. Reconnect to continue swiping.')).toBeVisible();
    await expect(deck.getByRole('button', { name: 'Like' })).toBeDisabled();
    await deck.press('ArrowRight');
    await expect(deck.getByRole('heading', { name: first.nickname })).toBeVisible();
    await page.context().setOffline(false);
    await expect(deck.getByRole('button', { name: 'Pass' })).toBeEnabled();
    await deck.press('ArrowLeft');
    await expect(deck.getByRole('heading', { name: second.nickname })).toBeVisible();

    const card = await deck.locator('[data-swipe-card]').boundingBox();
    if (!card) throw new Error('Expected a visible swipe card');
    const x = card.x + card.width / 2;
    const y = card.y + 40;
    const touch = await page.context().newCDPSession(page);
    await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 100, y }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await touch.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await touch.detach();

    await expect(deck.getByRole('heading', { name: last.nickname })).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 900 });
    await deck.getByRole('button', { name: 'Like' }).click();
    const dialog = page.getByRole('dialog', { name: 'It’s a match!' });
    await expect(dialog).toContainText(`You and ${last.nickname} liked each other.`);
    await expect(dialog.getByRole('button', { name: 'Keep swiping' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(deck).toBeFocused();
    await expect(deck.getByText('No more profiles to show right now.')).toBeVisible();
    await page.goto('/swipe');
    await expect(page.getByText('Belum ada profil lain untuk ditampilkan.')).toBeVisible();
    await page.goto('/en/profile');
    const matches = page.getByRole('region', { name: 'Active matches' });
    await matches.getByRole('button', { name: 'Unmatch', exact: true }).click();
    const unmatch = page.getByRole('dialog', { name: `Unmatch with ${last.nickname}?` });
    await unmatch.getByRole('button', { name: 'Cancel' }).click();
    await expect(matches.getByText(last.nickname)).toBeVisible();
    await matches.getByRole('button', { name: 'Unmatch', exact: true }).click();
    await unmatch.getByRole('button', { name: 'Unmatch', exact: true }).click();
    await expect(matches.getByText(last.nickname)).toHaveCount(0);
    await expect(matches.getByRole('heading', { name: 'Active matches' })).toBeFocused();

    await page.goto(`/en/users/${last.id}`);
    await page.getByRole('button', { name: 'Report', exact: true }).click();
    const report = page.getByRole('dialog', { name: `Report ${last.nickname}?` });
    await report.getByLabel('Reason for reporting').fill('   ');
    await report.getByRole('button', { name: 'Report', exact: true }).click();
    await expect(report.getByRole('alert')).toContainText('Enter a reason');
    await page.keyboard.press('Escape');
    await expect(report).toBeHidden();

    await page.getByRole('button', { name: 'Block', exact: true }).click();
    await page.getByRole('dialog', { name: `Block ${last.nickname}?` }).getByRole('button', { name: 'Block', exact: true }).click();
    await expect(page).toHaveURL(/\/en\/settings#blocked-users$/);
    const blocked = page.getByRole('region', { name: 'Blocked users' });
    await expect(blocked.getByText(last.nickname)).toBeVisible();
    await blocked.getByRole('button', { name: 'Unblock' }).click();
    await page.getByRole('dialog', { name: `Unblock ${last.nickname}?` }).getByRole('button', { name: 'Unblock' }).click();
    await expect(blocked.getByText(last.nickname)).toHaveCount(0);
    await expect(blocked.getByRole('heading', { name: 'Blocked users' })).toBeFocused();
  } finally {
    await cleanup();
  }
});

test('refreshes an open deck after a block and preserves focus when the last card leaves', async ({ page }, testInfo) => {
  const { account, api, cleanup } = swipeAccounts(testInfo.config.metadata.apiOrigin);
  try {
    const viewer = await account('Deck viewer');
    const candidate = await account('Deck candidate');
    await page.route('**/api/discovery/people?*', async (route) => {
      const url = new URL(route.request().url());
      url.searchParams.set('limit', '100');
      const response = await route.fetch({ url: url.href });
      const data: PeopleCandidatesPage = await response.json();
      await route.fulfill({ response, json: { items: data.items.filter(({ id }) => id === candidate.id), nextCursor: null } });
    });
    await signIn(page, viewer);
    await page.goto('/en/swipe');
    const deck = page.getByRole('region', { name: 'People to study with' });
    const card = deck.getByRole('heading', { name: candidate.nickname });
    const pass = deck.getByRole('button', { name: 'Pass', exact: true });
    await expect(card).toBeVisible();
    await pass.focus();

    expect((await api('/blocks', candidate.token, 'POST', { userId: viewer.id })).status).toBe(204);
    // The foreground refresh has a five-second interval; no navigation or manual reload should be needed.
    await expect(card).toHaveCount(0, { timeout: 10_000 });
    await expect(deck).toBeFocused();

    expect((await api(`/blocks/${viewer.id}`, candidate.token, 'DELETE')).status).toBe(204);
    await deck.getByRole('button', { name: 'Check again' }).click();
    await expect(card).toBeVisible();
    await pass.press('Enter');
    await expect(deck.getByText('No more profiles to show right now.')).toBeVisible();
    await expect(deck).toBeFocused();
  } finally {
    await cleanup();
  }
});
