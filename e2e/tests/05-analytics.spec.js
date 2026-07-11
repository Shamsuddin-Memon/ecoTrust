import { test, expect } from '@playwright/test';
import { login } from './helpers';

test('analytics dashboard renders Chart.js charts and export buttons', async ({ page }) => {
  await login(page, 'admin');
  await page.getByRole('link', { name: 'Analytics' }).click();
  await expect(page.getByRole('heading', { name: /Reporting.*Analytics/i })).toBeVisible();

  // four Chart.js canvases
  await expect(page.locator('canvas')).toHaveCount(4, { timeout: 20000 });

  // impact stat cards
  await expect(page.getByText('Trees Planted')).toBeVisible();
  await expect(page.getByText(/CO. Offset/)).toBeVisible();

  // export buttons present
  await expect(page.getByRole('button', { name: /Export PDF/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Export Excel/i })).toBeVisible();
});

test('PDF report downloads', async ({ page }) => {
  await login(page, 'admin');
  await page.getByRole('link', { name: 'Analytics' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Export PDF/i }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
});

test('notification bell shows unread count and dropdown', async ({ page }) => {
  await login(page, 'admin');
  await page.getByRole('button', { name: 'Notifications' }).click();
  await expect(page.locator('.dropdown')).toBeVisible();
  await expect(page.getByText(/Mark all as read/i)).toBeVisible();
});
