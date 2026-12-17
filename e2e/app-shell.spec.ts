import { expect, test } from './fixtures';

const navigationName = 'Navigasi utama';

test('adapts the same five links to the bottom bar, tablet rail, and desktop sidebar', async ({ page }) => {
  const height = 800;
  await page.setViewportSize({ width: 360, height });
  await page.goto('/home');

  const navigation = page.getByRole('navigation', { name: navigationName });
  const home = navigation.getByRole('link', { name: 'Beranda' });
  const swipe = navigation.getByRole('link', { name: 'Swipe' });
  await expect(navigation.getByRole('link')).toHaveCount(5);
  await expect(home).toHaveAttribute('aria-current', 'page');
  await expect(navigation.getByText('Beranda')).toBeVisible();

  const mobileBar = await navigation.boundingBox();
  expect(mobileBar).not.toBeNull();
  expect(mobileBar!.y + mobileBar!.height).toBeCloseTo(height, 0);
  expect((await home.boundingBox())!.width).toBeGreaterThanOrEqual(44);
  expect((await home.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect((await home.boundingBox())!.y).toBe((await swipe.boundingBox())!.y);

  await page.locator('main').evaluate((main) => { main.style.minHeight = '160vh'; });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(navigation).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('banner')).toBeInViewport({ ratio: 1 });
  await page.locator('main').evaluate((main) => { main.style.removeProperty('min-height'); });

  for (const width of [768, 1199]) {
    await page.setViewportSize({ width, height });
    await expect(navigation.getByText('Beranda')).toBeHidden();
    await expect(home).toBeVisible();
    expect((await navigation.boundingBox())!.width).toBeLessThan(100);
    expect((await home.boundingBox())!.y).toBeLessThan((await swipe.boundingBox())!.y);
  }

  for (const width of [1200, 1440]) {
    await page.setViewportSize({ width, height });
    await expect(navigation.getByText('Beranda')).toBeVisible();
    expect((await navigation.boundingBox())!.width).toBeGreaterThan(180);
    await expect(page.getByRole('banner').getByRole('link', { name: 'Cari orang atau ruang' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

test('opens the navigation destinations and keeps exactly one current page', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');

  const navigation = page.getByRole('navigation', { name: navigationName });
  await expect(navigation.getByRole('link', { name: 'Beranda' })).toHaveAttribute('aria-current', 'page');

  for (const [label, route, heading] of [
    ['Swipe', '/swipe', 'Swipe'],
    ['Ruang', '/rooms', 'Ruang'],
    ['Pesan', '/chats', 'Pesan'],
    ['Profil', '/profile', 'Profil'],
    ['Beranda', '/home', 'Halo, Shell tester!'],
  ]) {
    const link = navigation.getByRole('link', { name: label });
    await link.click();
    await expect(page).toHaveURL(new RegExp(`${route}$`));
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
    await expect(link).toHaveAttribute('aria-current', 'page');
    await expect(navigation.locator('[aria-current]')).toHaveCount(1);
  }

  const header = page.getByRole('banner');
  await header.getByRole('link', { name: 'Notifikasi' }).click();
  await expect(page.getByRole('heading', { name: 'Notifikasi', level: 1 })).toBeVisible();
  await expect(navigation.locator('[aria-current]')).toHaveCount(0);
  await header.getByRole('link', { name: 'Cari orang atau ruang' }).click();
  await expect(page.getByRole('heading', { name: 'Pencarian', level: 1 })).toBeVisible();
});

test('provides a keyboard shortcut past navigation and keeps links in the tab order', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');

  const skip = page.getByRole('link', { name: 'Langsung ke konten' });
  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();

  await page.goto('/home');
  const header = page.getByRole('banner');
  const navigation = page.getByRole('navigation', { name: navigationName });
  for (const link of [
    skip,
    header.getByRole('link', { name: 'Cari orang atau ruang' }),
    header.getByRole('link', { name: 'Notifikasi' }),
    header.getByRole('button', { name: 'EN - Beralih ke bahasa Inggris', exact: true }),
    navigation.getByRole('link', { name: 'Beranda' }),
    navigation.getByRole('link', { name: 'Swipe' }),
  ]) {
    await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
  }
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/swipe$/);
  await expect(navigation.getByRole('link', { name: 'Swipe' })).toHaveAttribute('aria-current', 'page');
});
