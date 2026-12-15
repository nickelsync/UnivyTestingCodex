import { expect, test } from '@playwright/test';

test('keeps Indonesian URLs canonical and renders English on a direct link', async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'Accept-Language': 'en-US,en;q=0.9' });
  await page.goto('/id/profile?view=summary');

  await expect(page).toHaveURL((url) => url.pathname === '/profile' && url.search === '?view=summary');
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  await expect(page.getByRole('heading', { name: 'Profil' })).toBeVisible();

  const response = await page.goto('/en/profile');
  expect(await response?.text()).toContain('<html lang="en"');
  const navigation = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(navigation.getByRole('link', { name: 'Profile' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { name: 'Profile' })).toBeVisible();
  await expect(page.getByText('This page is coming soon.')).toBeVisible();
});

test('switches languages and keeps the route, parameters, fragment, and navigation locale', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/rooms?sort=name&tag=math&tag=study#main-content');

  const toEnglish = page.getByRole('button', { name: 'Beralih ke bahasa Inggris' });
  await toEnglish.focus();
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL(/\/en\/rooms\?sort=name&tag=math&tag=study#main-content$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  const navigation = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(navigation.getByRole('link', { name: 'Rooms' })).toHaveAttribute('aria-current', 'page');

  await navigation.getByRole('link', { name: 'Chats' }).click();
  await expect(page).toHaveURL(/\/en\/chats$/);
  await expect(page.getByRole('heading', { name: 'Chats' })).toBeVisible();

  await page.getByRole('link', { name: 'Notifications' }).click();
  await expect(page).toHaveURL(/\/en\/notifications$/);
  await page.goto('/en/notifications?filter=unread#main-content');
  await page.getByRole('button', { name: 'Switch to Indonesian' }).click();
  await expect(page).toHaveURL((url) =>
    url.pathname === '/notifications' && url.search === '?filter=unread' && url.hash === '#main-content',
  );
  await expect(page.getByRole('heading', { name: 'Notifikasi' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
});
