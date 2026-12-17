import { expect, test } from './fixtures';

test('defaults to the dark palette and serves the Univy fonts locally', async ({ page }) => {
  const fontOrigins = new Set<string>();
  const browserErrors: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'font') fontOrigins.add(new URL(request.url()).origin);
  });
  page.on('pageerror', (error) => browserErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') browserErrors.push(message.text());
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');

  const body = page.locator('body');
  await expect(body).toHaveCSS('background-color', 'rgb(15, 17, 21)');
  await expect(body).toHaveCSS('color', 'rgb(247, 247, 242)');
  await expect(body).toHaveCSS('font-family', /Plus Jakarta Sans Variable/);

  const fontsLoaded = await page.evaluate(async () => {
    const families = ['Plus Jakarta Sans Variable', 'JetBrains Mono Variable', 'Caveat Variable'];
    const faces = await Promise.all(families.map((family) => document.fonts.load(`1rem "${family}"`)));
    return faces.every((matches) => matches.some((face) => face.status === 'loaded'));
  });
  expect(fontsLoaded).toBe(true);
  expect([...fontOrigins]).toEqual([new URL(page.url()).origin]);
  expect(browserErrors).toEqual([]);
});

test('restores the light theme on a small screen with enlarged text', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => localStorage.setItem('univy-theme', 'light'));
  await page.goto('/');
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });

  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(247, 247, 242)');
  const heading = page.getByRole('heading', { name: 'Halo, Shell tester!' });
  await expect(heading).toBeVisible();
  await expect(heading).toHaveCSS('font-size', '80px');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await page.goto('/en/settings');
  await expect(page.getByRole('combobox', { name: 'Theme', exact: true })).toHaveValue('light');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(247, 247, 242)');
});

test('follows operating system changes when the system theme is selected', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => localStorage.setItem('univy-theme', 'system'));
  await page.goto('/');

  const body = page.locator('body');
  await expect(body).toHaveCSS('background-color', 'rgb(247, 247, 242)');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(body).toHaveCSS('background-color', 'rgb(15, 17, 21)');
});
