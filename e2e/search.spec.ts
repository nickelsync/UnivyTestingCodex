import { expect, test } from './fixtures';
import { randomUUID } from 'node:crypto';
import { privacyVersion, termsVersion } from '../packages/shared/src';
import { localSupabase } from './local-supabase';

test('searches from Home and debounces, filters, and paginates users', async ({ page, context }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const queries: { q: string | null; tag: string | null; cursor: string | null }[] = [];
  const firstId = '8d8b35c0-b5c0-4e7a-b4f7-c1dc4900fc4d';
  const secondId = 'ccff73af-a63a-41a2-8e60-fdd09cd16620';
  await page.route('**/api/search/users?*', async (route) => {
    const params = new URL(route.request().url()).searchParams;
    const q = params.get('q');
    const tag = params.get('tag');
    const cursor = params.get('cursor');
    queries.push({ q, tag, cursor });
    const items = q === 'Study partner'
      ? [{ id: cursor ? secondId : firstId, nickname: cursor ? 'Study partner Two' : 'Study partner One', tag: 'mentor' }]
      : [];
    await route.fulfill({ json: { items, nextCursor: items.length && !cursor ? firstId : null } });
  });

  await page.goto('/en/home');
  await page.getByRole('searchbox', { name: 'Search people or rooms' }).fill('Study');
  await page.getByRole('searchbox', { name: 'Search people or rooms' }).press('Enter');
  await expect(page).toHaveURL(/\/en\/search\?q=Study$/);
  await expect(page.getByText('No results. Try another name or change your filters.')).toBeVisible();
  queries.length = 0;

  const name = page.getByRole('searchbox', { name: 'Search by name' });
  await name.press('End');
  await name.pressSequentially(' partner', { delay: 20 });
  await expect(page.getByRole('link', { name: 'Study partner One Mentor' })).toHaveAttribute('href', `/en/users/${firstId}`);
  expect(queries).toEqual([{ q: 'Study partner', tag: null, cursor: null }]);
  queries.length = 0;

  const filtered = page.waitForResponse((response) => new URL(response.url()).searchParams.get('tag') === 'mentor');
  await page.getByRole('combobox', { name: 'Profile tag', exact: true }).selectOption('mentor');
  await filtered;
  await expect(page.getByRole('link', { name: 'Study partner One Mentor' })).toBeVisible();
  expect(queries).toEqual([{ q: 'Study partner', tag: 'mentor', cursor: null }]);
  await page.getByRole('button', { name: 'Load more' }).press('Enter');
  await expect(page.getByRole('link', { name: 'Study partner Two Mentor' })).toBeVisible();
  expect(queries.at(-1)).toEqual({ q: 'Study partner', tag: 'mentor', cursor: firstId });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);

  await context.setOffline(true);
  await expect(page.getByText('You’re offline. Reconnect to search.')).toBeVisible();
});

test('waits for fresh search results when a previously visible profile becomes hidden', async ({ page }, info) => {
  const local = localSupabase();
  const suffix = randomUUID();
  const email = `search-visibility-${suffix}@example.com`;
  const nickname = `Search privacy ${suffix.slice(0, 8)}`;
  const password = randomUUID();
  const adminHeaders = { apikey: local.adminKey, Authorization: `Bearer ${local.adminKey}`, 'Content-Type': 'application/json' };
  const created = await fetch(`${local.url}/auth/v1/admin/users`, {
    method: 'POST', headers: adminHeaders, body: JSON.stringify({ email, password, email_confirm: true }),
  });
  expect(created.ok).toBe(true);
  const { id } = await created.json();
  let release = () => {};
  const pending = new Promise<void>((resolve) => { release = resolve; });
  try {
    const signedIn = await fetch(`${local.url}/auth/v1/token?grant_type=password`, {
      method: 'POST', headers: { apikey: local.publicKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    expect(signedIn.ok).toBe(true);
    const { access_token: token } = await signedIn.json();
    const api = (path: string, method: 'POST' | 'PATCH', body: object) => fetch(
      new URL(path, String(info.config.metadata.apiOrigin)),
      { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
    );
    expect((await api('/me/consent', 'POST', { termsVersion, privacyVersion, acceptDocuments: true, confirmAge: true })).status).toBe(204);
    expect((await api('/me', 'PATCH', { nickname })).ok).toBe(true);
    expect((await api('/me/preferences', 'PATCH', { discoverable: true })).ok).toBe(true);
    const firstResponse = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/search/users');
    await page.goto(`/en/search?q=${encodeURIComponent(nickname)}`);
    expect((await firstResponse).headers()['cache-control']).toBe('no-store');
    const profile = page.getByRole('link', { name: `${nickname} Student` });
    await expect(profile).toBeVisible();
    await page.getByRole('tab', { name: 'Rooms' }).click();
    expect((await api('/me/preferences', 'PATCH', { discoverable: false })).ok).toBe(true);

    const route = '**/api/search/users?*';
    await page.route(route, async (request) => {
      await pending;
      await request.continue();
    });
    const refreshed = page.waitForRequest((request) => new URL(request.url()).pathname === '/api/search/users');
    await page.getByRole('tab', { name: 'Users' }).click();
    await refreshed;
    await expect(profile).toHaveCount(0);
    release();
    await expect(page.getByText('No results. Try another name or change your filters.')).toBeVisible();
  } finally {
    release();
    expect((await fetch(`${local.url}/auth/v1/admin/users/${id}`, { method: 'DELETE', headers: adminHeaders })).ok).toBe(true);
  }
});
