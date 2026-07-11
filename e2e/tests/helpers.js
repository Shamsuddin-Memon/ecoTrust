import { expect } from '@playwright/test';

export const CREDS = {
  admin: { email: 'admin@ecotrust.pk', password: 'EcoTrust123' },
  ngo: { email: 'ngo@ecotrust.pk', password: 'EcoTrust123' },
  donor: { email: 'donor@ecotrust.pk', password: 'EcoTrust123' },
};

// Log in through the UI and land on the dashboard.
export async function login(page, who) {
  const { email, password } = CREDS[who];
  await page.goto('/login');
  await page.locator('input[type=email]').fill(email);
  await page.locator('input[type=password]').fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page.getByText(/Hello,/)).toBeVisible({ timeout: 20000 });
}

export function uniq(prefix) {
  return `${prefix} ${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 900 + 100)}`;
}
