import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { termsVersion, privacyVersion, type CursorPage, type RoomSummary } from '../packages/shared/src';
import { localSupabase } from './local-supabase';

function roomFixture(apiUrl: string, names: string[]) {
  const local = localSupabase();
  const apiOrigin = new URL(apiUrl);
  const admin = { apikey: local.adminKey, Authorization: `Bearer ${local.adminKey}`, 'Content-Type': 'application/json' };
  const userIds: string[] = [];
  const apiRequire = createRequire(resolve('apps/api/package.json'));
  const { PrismaPg } = apiRequire('@prisma/adapter-pg');
  const { PrismaClient } = apiRequire('./dist/generated/prisma/client');
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: local.database }) }) as {
    room: { deleteMany(filter: { where: { name: { in: string[] } } }): Promise<unknown> };
    roomMember: { createMany(input: { data: { roomId: string; userId: string }[] }): Promise<unknown> };
    $disconnect(): Promise<void>;
  };

  async function createUser() {
    const email = `rooms-web-${randomUUID()}@example.com`;
    const password = randomUUID();
    const created = await fetch(`${local.url}/auth/v1/admin/users`, {
      method: 'POST', headers: admin, body: JSON.stringify({ email, password, email_confirm: true }),
    });
    expect(created.ok).toBe(true);
    const { id } = await created.json();
    userIds.push(id);
    return { id, email, password };
  }

  async function account(tag: 'mentor' | 'student') {
    const { id, email, password } = await createUser();
    const signedIn = await fetch(`${local.url}/auth/v1/token?grant_type=password`, {
      method: 'POST', headers: { apikey: local.publicKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    expect(signedIn.ok).toBe(true);
    const { access_token: token } = await signedIn.json();
    async function api(path: string, method: string, body: object) {
      return fetch(new URL(path, apiOrigin), {
        method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
    }
    expect((await api('/me/consent', 'POST', { termsVersion, privacyVersion, acceptDocuments: true, confirmAge: true })).status).toBe(204);
    expect((await api('/me', 'PATCH', { nickname: `Room ${tag}`, tag })).ok).toBe(true);
    return { id, email, password, api };
  }

  async function addMembers(roomId: string, count: number) {
    const users = await Promise.all(Array.from({ length: count }, () => createUser()));
    await db.roomMember.createMany({ data: users.map(({ id: userId }) => ({ roomId, userId })) });
  }

  async function signIn(tab: Page, user: { email: string; password: string }) {
    await tab.goto('/en/login');
    await tab.getByLabel('Email').fill(user.email);
    await tab.getByLabel('Password', { exact: true }).fill(user.password);
    await tab.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(tab).toHaveURL(/\/en\/home$/);
  }

  async function cleanup() {
    try {
      await db.room.deleteMany({ where: { name: { in: names } } });
    } finally {
      await db.$disconnect();
      await Promise.all(userIds.map((id) => fetch(`${local.url}/auth/v1/admin/users/${id}`, { method: 'DELETE', headers: admin })));
    }
  }

  return { account, addMembers, signIn, cleanup };
}

test('creates and joins rooms while keeping private detail behind membership', async ({ page, browser, baseURL }, info) => {
  const privateName = `SQL workshop ${randomUUID().slice(0, 8)}`;
  const publicName = `Open study ${randomUUID().slice(0, 8)}`;
  const { account, signIn, cleanup } = roomFixture(String(info.config.metadata.apiOrigin), [privateName, publicName]);
  const peer = await browser.newContext({ baseURL });
  try {
    const owner = await account('mentor');
    const student = await account('student');
    const visitor = await peer.newPage();
    await signIn(page, owner);
    await signIn(visitor, student);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/en/rooms');
    await page.getByRole('link', { name: 'Create room', exact: true }).click();
    await page.getByLabel('Room name').fill(privateName);
    await page.getByLabel('Description').fill('Practice SQL together');
    await page.getByLabel('Category').fill('Databases');
    await page.getByLabel('Tags (comma-separated)').fill('SQL, Queries');
    await page.getByLabel('Visibility').selectOption('private');
    await page.getByRole('button', { name: 'Create room', exact: true }).click();
    await expect(page.getByRole('heading', { name: privateName })).toBeVisible();
    await expect(page.getByText('#general')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    const roomId = await page.getByLabel('Room ID').inputValue();
    await page.getByRole('button', { name: 'Generate room code' }).click();
    const issued = page.getByLabel('Share this room code with the room ID');
    await expect(issued).toHaveValue(/^[A-Za-z0-9_-]{22}$/);

    async function expectPrivateRoomDenied(locale: 'id' | 'en') {
      const response = await visitor.goto(`${locale === 'en' ? '/en' : ''}/rooms/${roomId}`);
      expect(response?.status()).toBe(404);
      await expect(visitor.locator('html')).toHaveAttribute('lang', locale);
      await expect(visitor.getByRole('heading', {
        name: locale === 'en' ? 'Page not found' : 'Halaman tidak ditemukan', level: 1,
      })).toBeVisible();
      await expect(visitor.getByText(privateName, { exact: true })).toHaveCount(0);
      await expect(visitor.getByText('Practice SQL together', { exact: true })).toHaveCount(0);
      await expect(visitor.getByText('#general', { exact: true })).toHaveCount(0);
    }
    await expectPrivateRoomDenied('id');
    await visitor.goto('/en/rooms');
    await expect(visitor.getByRole('link', { name: 'Create room', exact: true })).toHaveCount(0);
    await expect(visitor.getByRole('heading', { name: privateName })).toHaveCount(0);
    const codeForm = visitor.locator('form').filter({ has: visitor.getByRole('button', { name: 'Join with code' }) });
    await codeForm.getByLabel('Room ID').fill(roomId);
    await codeForm.getByLabel('Room code').fill(await issued.inputValue());
    await codeForm.getByRole('button', { name: 'Join with code' }).click();
    await expect(visitor.getByRole('heading', { name: privateName })).toBeVisible();
    await expect(visitor.getByText('#general')).toBeVisible();
    await visitor.getByRole('button', { name: 'Leave room' }).click();
    await expect(visitor).toHaveURL(/\/en\/rooms$/);
    await expectPrivateRoomDenied('en');
    await visitor.goto('/en/rooms');
    await expect(visitor.getByRole('heading', { name: privateName })).toHaveCount(0);

    const requestForm = visitor.locator('form').filter({ has: visitor.getByRole('button', { name: 'Request to join' }) });
    await requestForm.getByLabel('Room ID').fill(roomId);
    await requestForm.getByRole('button', { name: 'Request to join' }).click();
    await expect(visitor.getByText('Your join request was submitted.')).toBeVisible();
    await page.reload();
    await page.getByRole('button', { name: 'Approve', exact: true }).press('Enter');
    await expect(page.getByText('No pending join requests.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Join requests' })).toBeFocused();
    await visitor.goto(`/en/rooms/${roomId}`);
    await expect(visitor.getByText('#general')).toBeVisible();
    await visitor.getByRole('button', { name: 'Leave room' }).click();
    await expect(visitor).toHaveURL(/\/en\/rooms$/);

    await page.getByLabel('User ID', { exact: true }).fill(student.id);
    await page.getByRole('button', { name: 'Send invitation' }).click();
    await expect(page.getByText('Changes saved.')).toBeVisible();
    await visitor.reload();
    await visitor.getByRole('button', { name: 'Accept invitation' }).click();
    await expect(visitor.getByText('#general')).toBeVisible();

    const created = await owner.api('/rooms', 'POST', {
      name: publicName, category: 'Databases', level: 'beginner', visibility: 'public',
    });
    expect(created.status).toBe(201);
    const { id } = await created.json();
    await visitor.setViewportSize({ width: 1440, height: 900 });
    await visitor.route('**/api/discovery/rooms?*', async (route) => {
      const target = new URL(route.request().url());
      target.searchParams.set('limit', '100');
      const response = await route.fetch({ url: target.href });
      const data: CursorPage<RoomSummary> = await response.json();
      expect(data.items.some(({ id }) => id === roomId)).toBe(false);
      await route.fulfill({ response, json: { items: data.items.filter((room) => room.id === id), nextCursor: null } });
    });
    await visitor.goto('/en/swipe');
    await visitor.getByRole('tab', { name: 'People' }).press('ArrowRight');
    const roomsTab = visitor.getByRole('tab', { name: 'Rooms' });
    await expect(roomsTab).toHaveAttribute('aria-selected', 'true');
    const deck = visitor.getByRole('region', { name: 'Rooms to explore' });
    await expect(deck.getByRole('heading', { name: publicName })).toBeVisible();
    await expect(deck.getByRole('button', { name: 'Pass' })).toBeVisible();
    await expect(deck.getByRole('button', { name: 'Open room' })).toBeVisible();
    const card = await deck.locator('[data-swipe-card]').boundingBox();
    if (!card) throw new Error('Expected a room swipe card');
    const x = card.x + card.width / 2;
    const y = card.y + card.height / 2;
    await visitor.mouse.move(x, y);
    await visitor.mouse.down();
    await visitor.mouse.move(x + 100, y, { steps: 5 });
    await visitor.mouse.up();
    await expect(visitor).toHaveURL(new RegExp(`/en/rooms/${id}$`));
    await expect(visitor.getByRole('heading', { name: publicName })).toBeVisible();
    await expect(visitor.getByText('#general')).toHaveCount(0);
    await visitor.goBack();
    await expect(roomsTab).toHaveAttribute('aria-selected', 'true');
    await expect(deck.getByText('No more rooms to show right now.')).toBeVisible();
    await visitor.goto(`/en/rooms/${id}`);
    await visitor.getByRole('button', { name: 'Join room', exact: true }).press('Enter');
    await expect(visitor.getByText('#general')).toBeVisible();
    await expect(visitor.getByRole('heading', { name: publicName })).toBeFocused();
  } finally {
    try {
      await peer.close();
    } finally {
      await cleanup();
    }
  }
});

test('filters public rooms and joins a private room from its exact code', async ({ page }, info) => {
  const suffix = randomUUID().slice(0, 8);
  const privateName = `Private SQL ${suffix}`;
  const publicName = `Public SQL ${suffix}`;
  const { account, signIn, cleanup } = roomFixture(String(info.config.metadata.apiOrigin), [privateName, publicName]);
  try {
    const owner = await account('mentor');
    const student = await account('student');
    const fields = { category: 'Databases', tags: ['SQL'], level: 'beginner' };
    const [privateRoom, publicRoom] = await Promise.all([
      owner.api('/rooms', 'POST', { ...fields, name: privateName, visibility: 'private' }),
      owner.api('/rooms', 'POST', { ...fields, name: publicName, visibility: 'public' }),
    ]);
    expect(privateRoom.status).toBe(201);
    expect(publicRoom.status).toBe(201);
    const { id } = await privateRoom.json();
    const issued = await owner.api(`/rooms/${id}/codes`, 'POST', {});
    expect(issued.ok).toBe(true);
    const { code } = await issued.json();

    await signIn(page, student);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(`/en/search?tab=rooms&q=${suffix}`);
    await page.getByLabel('Category', { exact: true }).fill('Databases');
    await page.getByLabel('Room tag', { exact: true }).fill('SQL');
    const level = page.getByRole('combobox', { name: 'Level', exact: true });
    await level.selectOption('beginner');
    const results = page.getByRole('region', { name: 'Search results' });
    await expect(results.getByRole('heading', { name: publicName })).toBeVisible();
    await expect(results.getByRole('heading', { name: privateName })).toHaveCount(0);
    await level.selectOption('advanced');
    await expect(results.getByText('No results. Try another name or change your filters.')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);

    const lookup = page.getByRole('region', { name: 'Find a room by code' });
    const codeInput = lookup.getByLabel('Room code');
    const findRoom = lookup.getByRole('button', { name: 'Find room', exact: true });
    const status = lookup.getByRole('status');
    await expect(status).toBeAttached();
    let lookupRequests = 0;
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/api/search/code') lookupRequests += 1;
    });
    await codeInput.focus();
    await page.keyboard.insertText(`${code}x`);
    await expect(codeInput).toHaveValue(/^[A-Za-z0-9_-]{23}$/);
    await findRoom.press('Enter');
    await expect(lookup.getByRole('alert')).toHaveText('Enter the full 22-character room code.');
    await expect(lookup.getByRole('heading', { name: privateName })).toHaveCount(0);
    expect(lookupRequests).toBe(0);

    await codeInput.fill(code);
    await findRoom.press('Enter');
    await expect(status).toHaveText(`Room found: ${privateName}`);
    await expect(status).toHaveAttribute('aria-atomic', 'true');
    await expect(lookup.getByRole('heading', { name: privateName })).toBeVisible();
    expect(page.url()).not.toContain(code);
    expect((await page.request.get(`/en/rooms/${id}`)).status()).toBe(404);
    await lookup.getByRole('button', { name: 'Join with code' }).click();
    await expect(page.getByRole('heading', { name: privateName })).toBeVisible();
    await expect(page.getByText('#general')).toBeVisible();
    const channels = page.getByRole('navigation', { name: 'Channels' });
    const members = page.getByRole('complementary', { name: 'Members' });
    await expect(channels.getByRole('link', { name: '#general' })).toHaveAttribute('aria-current', 'true');
    await expect(members.getByText('Room mentor')).toBeVisible();
    await expect(members.getByText('Room student')).toBeVisible();
    const tabs = page.getByRole('tablist', { name: 'Room areas' });
    await tabs.getByRole('tab', { name: 'Discussion' }).press('ArrowRight');
    await expect(tabs.getByRole('tab', { name: 'Practice' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tabpanel', { name: 'Practice' })).toContainText('No practice questions yet.');
    await tabs.getByRole('tab', { name: 'Practice' }).press('End');
    await expect(page.getByRole('tabpanel', { name: 'Resources' })).toContainText('No resources yet.');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    await page.goto('/en/home');
    await expect(page.getByRole('region', { name: 'My rooms' }).getByRole('heading', { name: privateName })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Recommended rooms' }).getByRole('heading', { name: privateName })).toHaveCount(0);
  } finally {
    await cleanup();
  }
});

test('keeps the active area during channel and member pagination', async ({ page }, info) => {
  const name = `Room paging ${randomUUID()}`;
  const { account, addMembers, signIn, cleanup } = roomFixture(String(info.config.metadata.apiOrigin), [name]);
  try {
    const owner = await account('mentor');
    const created = await owner.api('/rooms', 'POST', { name, category: 'Study', level: 'beginner', visibility: 'private' });
    expect(created.status).toBe(201);
    const { id } = await created.json();
    const channelsAdded = await Promise.all(Array.from({ length: 12 }, (_, index) =>
      owner.api(`/rooms/${id}/channels`, 'POST', { name: `study-${index + 1}` })));
    expect(channelsAdded.map(({ status }) => status)).toEqual(Array(12).fill(201));
    await addMembers(id, 12);
    await signIn(page, owner);
    await page.goto(`/en/rooms/${id}`);

    const tabs = page.getByRole('tablist', { name: 'Room areas' });
    const channels = page.getByRole('navigation', { name: 'Channels' });
    const members = page.getByRole('complementary', { name: 'Members' });
    const resources = tabs.getByRole('tab', { name: 'Resources' });
    const practice = tabs.getByRole('tab', { name: 'Practice' });
    await resources.click();
    await expect(resources).toHaveAttribute('aria-selected', 'true');
    await channels.getByRole('link', { name: 'Next page' }).click();
    await expect(channels.getByRole('link', { name: 'First page' })).toBeVisible();
    await expect(resources).toHaveAttribute('aria-selected', 'true');
    expect(new URL(page.url()).searchParams.get('area')).toBe('resources');

    await practice.click();
    await expect(practice).toHaveAttribute('aria-selected', 'true');
    await members.getByRole('link', { name: 'Next page' }).click();
    await expect(members.getByRole('link', { name: 'First page' })).toBeVisible();
    await expect(practice).toHaveAttribute('aria-selected', 'true');
    expect(new URL(page.url()).searchParams.get('area')).toBe('practice');
    await channels.getByRole('link', { name: 'First page' }).click();
    await expect(channels.getByRole('link', { name: 'Next page' })).toBeVisible();
    await expect(practice).toHaveAttribute('aria-selected', 'true');
    await members.getByRole('link', { name: 'First page' }).click();
    await expect(members.getByRole('link', { name: 'Next page' })).toBeVisible();
    await expect(practice).toHaveAttribute('aria-selected', 'true');
    await channels.getByRole('link', { name: /^#study-/ }).first().click();
    await expect(tabs.getByRole('tab', { name: 'Discussion' })).toHaveAttribute('aria-selected', 'true');
  } finally {
    await cleanup();
  }
});
