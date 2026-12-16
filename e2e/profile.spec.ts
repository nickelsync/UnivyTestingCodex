import { expect, test } from '@playwright/test';
import { Buffer } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import { localSupabase } from './local-supabase';

test('edits a profile, applies preferences and deletes the account with its password', async ({ page }) => {
  test.setTimeout(45_000);
  const local = localSupabase();
  const email = `profile-web-${randomUUID()}@example.com`;
  const password = randomUUID();
  const headers = { apikey: local.adminKey, Authorization: `Bearer ${local.adminKey}`, 'Content-Type': 'application/json' };
  const created = await fetch(`${local.url}/auth/v1/admin/users`, {
    method: 'POST', headers, body: JSON.stringify({ email, password, email_confirm: true }),
  });
  expect(created.ok).toBe(true);
  const { id } = await created.json();
  let deleted = false;
  try {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/en/login');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByLabel('I accept the Terms of Service and Privacy Policy.').check();
    await page.getByLabel('I confirm that I am at least 17 years old.').check();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Skip for now' }).click();
    await expect(page).toHaveURL(/\/en\/home$/);
    await page.goto('/en/profile');
    await expect(page.getByRole('heading', { name: 'No nickname yet' })).toBeVisible();
    await page.getByLabel('Nickname', { exact: true }).fill('ab');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toContainText('Use 3–30 characters');
    await expect(page.getByLabel('Nickname', { exact: true })).toHaveValue('ab');
    await expect(page.getByRole('heading', { name: 'No nickname yet' })).toBeVisible();
    await page.getByLabel('Nickname', { exact: true }).fill('Rani');
    await page.getByLabel('Bio', { exact: true }).fill('Learning together');
    await page.getByLabel('Skills', { exact: true }).fill('SQL\nDesign');
    await page.context().setOffline(true);
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    await page.context().setOffline(false);
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('heading', { name: 'Rani' })).toBeVisible();
    await expect(page.getByRole('listitem').filter({ hasText: 'SQL' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);

    await page.getByLabel('Choose an image').setInputFiles({
      name: 'avatar.png', mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWMwTpsJAAICATMDms/iAAAAAElFTkSuQmCC', 'base64'),
    });
    await page.getByRole('button', { name: 'Upload avatar' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Avatar updated.' })).toBeVisible();
    await expect(page.locator('img').first()).toHaveJSProperty('naturalWidth', 1);

    await page.getByRole('link', { name: 'Settings', exact: true }).click();
    await expect(page.getByLabel('Show my profile in Swipe and Search')).not.toBeChecked();
    await page.getByLabel('Show my profile in Swipe and Search').check();
    await page.getByRole('combobox', { name: 'Language', exact: true }).selectOption('id', { timeout: 5000 });
    await page.getByRole('combobox', { name: 'Theme', exact: true }).selectOption('light', { timeout: 5000 });
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page).toHaveURL(/\/settings\?notice=saved$/);
    await expect(page.getByRole('heading', { name: 'Pengaturan' })).toBeVisible();
    await expect(page.locator('html')).toHaveClass(/light/);
    await page.reload();
    await expect(page.getByLabel('Tampilkan profilku di Swipe dan Pencarian')).toBeChecked();
    await expect(page.getByRole('combobox', { name: 'Tema', exact: true })).toHaveValue('light');
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(247, 247, 242)');
    await page.setViewportSize({ width: 1440, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1440);

    await page.getByText('Hapus akun', { exact: true }).click();
    await page.getByLabel('Kata sandi saat ini').fill('incorrect');
    await page.getByRole('button', { name: 'Hapus akun secara permanen' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toContainText('Masukkan kata sandi');
    await page.getByLabel('Kata sandi saat ini').fill(password);
    await page.getByRole('button', { name: 'Hapus akun secara permanen' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Akunmu sudah dihapus.' })).toBeVisible();
    deleted = true;
    await page.goto('/profile');
    await expect(page).toHaveURL(/\/login$/);
  } finally {
    if (!deleted) {
      const list = await fetch(`${local.url}/storage/v1/object/list/avatars`, {
        method: 'POST', headers, body: JSON.stringify({ prefix: id }),
      });
      if (list.ok) {
        const files: { name: string; id: string | null }[] = await list.json();
        await fetch(`${local.url}/storage/v1/object/avatars`, {
          method: 'DELETE', headers, body: JSON.stringify({ prefixes: files.filter((file) => file.id).map((file) => `${id}/${file.name}`) }),
        });
      }
      await fetch(`${local.url}/auth/v1/admin/users/${id}`, { method: 'DELETE', headers });
    }
  }
});
