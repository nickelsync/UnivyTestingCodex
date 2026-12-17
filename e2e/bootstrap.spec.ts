import { expect, test } from './fixtures';

test('opens the Univy page in the production build', async ({ page }) => {
  const response = await page.goto('/');

  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle('Univy');
  await expect(page.getByRole('heading', { name: 'Halo, Shell tester!', level: 1 })).toBeVisible();
});
