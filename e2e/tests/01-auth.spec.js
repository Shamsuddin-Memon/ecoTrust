import { test, expect } from '@playwright/test';
import { login, uniq } from './helpers';

test('login as admin, ngo, donor and see role-specific dashboard', async ({ page }) => {
  await login(page, 'admin');
  await expect(page.getByRole('link', { name: 'Admin Panel' })).toBeVisible();

  await login(page, 'ngo');
  await expect(page.getByRole('link', { name: 'My Projects' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Start Project' })).toBeVisible();

  await login(page, 'donor');
  await expect(page.getByRole('link', { name: 'My Donations' })).toBeVisible();
});

test('invalid credentials show an error', async ({ page }) => {
  await page.goto('/login');
  await page.locator('input[type=email]').fill('admin@ecotrust.pk');
  await page.locator('input[type=password]').fill('wrongpass');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page.getByText(/Invalid email or password/i)).toBeVisible();
});

test('register a new account and get redirected to login with a notice', async ({ page }) => {
  await page.goto('/register');
  const email = `pw-${Date.now()}@example.com`;
  await page.getByPlaceholder('Your full name').fill('Playwright Tester');
  await page.getByPlaceholder('you@example.com').fill(email);
  await page.getByPlaceholder('At least 6 characters').fill('secret123');
  await page.getByPlaceholder('Repeat your password').fill('secret123');
  await page.getByRole('button', { name: 'Create Account' }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.locator('.alert.success')).toContainText(/created/i);
});

test('forgot-password issues a reset link (demo)', async ({ page }) => {
  await page.goto('/forgot-password');
  await page.locator('input[type=email]').fill('donor@ecotrust.pk');
  await page.getByRole('button', { name: 'Send Reset Link' }).click();
  await expect(page.locator('.alert.success')).toContainText(/reset link/i);
});
