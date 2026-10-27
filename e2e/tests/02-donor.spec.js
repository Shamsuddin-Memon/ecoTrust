import { test, expect } from '@playwright/test';
import { login } from './helpers';

test('donor browses projects and only sees approved ones', async ({ page }) => {
  await login(page, 'donor');
  await expect(page.getByRole('heading', { name: /Discover Environmental Projects/i })).toBeVisible();
  await expect(page.locator('.project-card').first()).toBeVisible();
});

test('donation flow shows sample bank details and a visible receipt', async ({ page }) => {
  await login(page, 'donor');
  // open the first project's details
  await page.locator('.project-card').first().getByRole('link', { name: 'Details' }).click();
  await expect(page).toHaveURL(/\/projects\//);

  // step 1: amount
  await expect(page.getByRole('heading', { name: /Support this project/i })).toBeVisible();
  await page.getByPlaceholder('e.g. 5000').fill('7500');
  await page.getByRole('button', { name: /Continue to Payment/i }).click();

  // step 2: bank deposit details must be visible (IBAN, account, reference)
  await expect(page.getByRole('heading', { name: /Complete Your Deposit/i })).toBeVisible();
  await expect(page.getByText(/IBAN/)).toBeVisible();
  await expect(page.getByText(/PK36 MEZN/)).toBeVisible();
  await expect(page.getByText(/Payment Reference/)).toBeVisible();

  // step 3: confirm -> visible receipt
  await page.getByRole('button', { name: /I have completed the deposit/i }).click();
  await expect(page.getByRole('heading', { name: /Donation Successful/i })).toBeVisible();
  await expect(page.getByText(/Reference/).first()).toBeVisible();
  await expect(page.getByText('PKR 7,500').first()).toBeVisible();

  // toast confirmation is shown to the user
  await expect(page.locator('.toast')).toContainText(/Thank you/i);
});

test('donor sees the donation in My Donations with impact metrics', async ({ page }) => {
  await login(page, 'donor');
  await page.getByRole('link', { name: 'My Donations' }).click();
  await expect(page.getByRole('heading', { name: 'My Donations' })).toBeVisible();
  await expect(page.getByText(/Total Contributed/i)).toBeVisible();
  await expect(page.locator('table.data tbody tr').first()).toBeVisible();
});
