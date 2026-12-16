import { expect, test } from './fixtures';

test('keeps Indonesian URLs canonical and renders English on a direct link', async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'Accept-Language': 'en-US,en;q=0.9' });
  await page.goto('/id/profile?view=summary');

  await expect(page).toHaveURL((url) => url.pathname === '/profile' && url.search === '?view=summary');
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  await expect(page.getByRole('heading', { name: 'Profil', exact: true, level: 1 })).toBeVisible();

  const response = await page.goto('/en/profile');
  expect(await response?.text()).toContain('<html lang="en"');
  const navigation = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(navigation.getByRole('link', { name: 'Profile' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { name: 'Profile', exact: true, level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Edit profile', exact: true })).toBeVisible();
});

test('switches languages and keeps the route, parameters, fragment, and navigation locale', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/rooms?sort=name&tag=math&tag=study#main-content');

  const toEnglish = page.getByRole('button', { name: 'EN - Beralih ke bahasa Inggris', exact: true });
  await expect(toEnglish).toHaveText('EN');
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
  const toIndonesian = page.getByRole('button', { name: 'ID - Switch to Indonesian', exact: true });
  await expect(toIndonesian).toHaveText('ID');
  await toIndonesian.click();
  await expect(page).toHaveURL((url) =>
    url.pathname === '/notifications' && url.search === '?filter=unread' && url.hash === '#main-content',
  );
  await expect(page.getByRole('heading', { name: 'Notifikasi' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
});

test.describe('server-rendered not-found page', () => {
  test.use({ javaScriptEnabled: false });

  for (const { locale, prefix, heading, home } of [
    { locale: 'id', prefix: '', heading: 'Halaman tidak ditemukan', home: 'Kembali ke beranda' },
    { locale: 'en', prefix: '/en', heading: 'Page not found', home: 'Back to home' },
  ]) {
    test(`renders a localized ${locale} 404 with a link back home`, async ({ page }) => {
      for (const missingPath of ['/stage-verification-gap', '/stage-verification-gap/missing.html']) {
        const path = `${prefix}${missingPath}`;
        const response = await page.goto(path);

        expect(response?.status()).toBe(404);
        await expect(page).toHaveURL((url) => url.pathname === path);
        await expect(page.locator('html')).toHaveAttribute('lang', locale);
        await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
      }

      const homeLink = page.getByRole('link', { name: home });
      await expect(homeLink).toHaveAttribute('href', `${prefix}/home`);
      await page.keyboard.press('Tab');
      await expect(homeLink).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL((url) => url.pathname === `${prefix}/home`);
    });
  }
});
