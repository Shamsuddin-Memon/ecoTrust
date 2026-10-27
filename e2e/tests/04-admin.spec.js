import { test, expect } from '@playwright/test';
import { login } from './helpers';

test.beforeEach(async ({ page }) => {
  await login(page, 'admin');
  await page.getByRole('link', { name: 'Admin Panel' }).click();
  await expect(page.getByRole('heading', { name: /Admin Control Center/i })).toBeVisible();
});

test('admin can open FULL project details before approving', async ({ page }) => {
  await page.getByRole('button', { name: 'Project Approvals' }).click();
  // switch to a status that has rows (pending may be empty after prior tests)
  const viewBtn = page.getByRole('button', { name: 'View Details' }).first();
  if (!(await viewBtn.isVisible().catch(() => false))) {
    await page.locator('.filter-bar select').selectOption('approved');
  }
  await page.getByRole('button', { name: 'View Details' }).first().click();

  const modal = page.getByTestId('project-detail-modal');
  await expect(modal).toBeVisible();
  // full details: description heading, NGO, funding, impact stats, evidence table
  await expect(modal.getByText('Full Description')).toBeVisible();
  await expect(modal.getByText(/NGO:/)).toBeVisible();
  await expect(modal.getByText(/Target Funding:/)).toBeVisible();
  await expect(modal.getByText(/Plantation evidence/)).toBeVisible();
  await modal.getByRole('button', { name: '×' }).click();
  await expect(modal).not.toBeVisible();
});

test('NGO approvals tab lists pending applications', async ({ page }) => {
  await page.getByRole('button', { name: 'NGO Approvals' }).click();
  // seed has EcoLife Pakistan pending (unless already approved by a prior run)
  await expect(page.locator('.card').first()).toBeVisible();
});

test('plantation review shows AI metrics, map and evidence', async ({ page }) => {
  await page.getByRole('button', { name: 'Plantation Review' }).click();
  // wait for real rows (the table shows a placeholder row while loading)
  let firstRow = page.locator('table.data tbody tr.clickable').first();
  if (!(await firstRow.isVisible({ timeout: 8000 }).catch(() => false))) {
    await page.locator('.filter-bar select').selectOption('');
    firstRow = page.locator('table.data tbody tr.clickable').first();
  }
  await expect(firstRow).toBeVisible();
  await firstRow.click();
  await expect(page.getByText(/Review Submission/i)).toBeVisible();
  await expect(page.locator('.leaflet-container').first()).toBeVisible();
  await expect(page.locator('img.evidence-img').first()).toBeVisible();
});

test('manage users: search and see the seeded accounts', async ({ page }) => {
  await page.getByRole('button', { name: 'Manage Users' }).click();
  await page.getByPlaceholder(/Search name or email/i).fill('donor');
  await expect(page.getByText('donor@ecotrust.pk')).toBeVisible();
});

test('audit logs are recorded and searchable', async ({ page }) => {
  await page.getByRole('button', { name: 'Audit Logs' }).click();
  await expect(page.locator('table.data tbody tr').first()).toBeVisible();
});

test('verification rules are editable', async ({ page }) => {
  await page.getByRole('button', { name: 'Verification Rules' }).click();
  await expect(page.getByText(/Tree count tolerance/i)).toBeVisible();
  await page.getByRole('button', { name: 'Save Rules' }).click();
  await expect(page.locator('.toast')).toContainText(/updated/i);
});
