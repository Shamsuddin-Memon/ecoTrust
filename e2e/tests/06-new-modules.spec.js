import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'url';
import path from 'path';
import { login, uniq } from './helpers';

const SAMPLE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'sample-data', 'plantation-site-3.jpg');

/* ---------- Admin monitoring: system health & uptime ---------- */
test('admin System Health panel shows API, database, AI engine and email status', async ({ page }) => {
  await login(page, 'admin');
  await page.goto('/admin?tab=System%20Health');
  await expect(page.getByText(/Platform status/i)).toBeVisible({ timeout: 20000 });
  await expect(page.locator('.health-card', { hasText: 'REST API' })).toBeVisible();
  await expect(page.locator('.health-card', { hasText: 'MongoDB' })).toBeVisible();
  await expect(page.locator('.health-card', { hasText: 'AI Service' })).toBeVisible();
  await expect(page.locator('.health-card', { hasText: 'Email channel' })).toBeVisible();
  await expect(page.getByText(/Verification queue/i)).toBeVisible();
});

/* ---------- Audit logs: export for external audit systems ---------- */
test('audit logs can be exported as CSV', async ({ page }) => {
  await login(page, 'admin');
  await page.goto('/admin?tab=Audit%20Logs');
  await expect(page.locator('table.data tbody tr').first()).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Export CSV/i }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/ecotrust-audit-.*\.csv$/);
});

/* ---------- Escalation workflow: admin requests re-upload, NGO re-uploads ---------- */
test('admin can request a re-upload with a note and the NGO can re-upload corrected evidence', async ({ page }) => {
  await login(page, 'admin');
  await page.goto('/admin?tab=Plantation%20Review');
  // pick a pending submission (seed has one; if none, fall back to mismatch)
  let row = page.locator('table.data tbody tr.clickable').first();
  if (!(await row.isVisible().catch(() => false))) {
    await page.locator('.filter-bar select').selectOption('mismatch');
    row = page.locator('table.data tbody tr.clickable').first();
  }
  await row.click();
  await expect(page.getByText(/Review Submission/i)).toBeVisible();
  await page.getByPlaceholder(/full-site drone image/i).fill('Playwright: please re-upload a clearer image.');
  await page.getByRole('button', { name: /Request re-upload/i }).click();
  await expect(page.locator('.toast')).toContainText(/Re-upload requested/i);

  // NGO side: the flagged record offers a Re-upload action
  await login(page, 'ngo');
  await page.getByRole('link', { name: 'My Projects' }).click();
  await expect(page.getByText(/need(s)? corrected evidence/i)).toBeVisible();
  await page.getByRole('button', { name: 'Re-upload' }).first().click();
  await expect(page.getByRole('heading', { name: /Re-upload corrected evidence/i })).toBeVisible();
  await page.locator('.modal input[type=number]').fill('1000');
  await page.locator('.modal input[type=file]').setInputFiles(SAMPLE);
  await page.getByRole('button', { name: /Re-upload & Verify/i }).click();
  // AI re-runs and the result panel opens for the record
  await expect(page.getByTestId('ai-result')).toBeVisible({ timeout: 60000 });
  await expect(page.getByText(/Previous submissions/i)).toBeVisible();
});

/* ---------- Offline field capture with synchronisation ---------- */
test('field data captured offline is queued and synced automatically when back online', async ({ page, context }) => {
  await login(page, 'ngo');
  await page.getByRole('link', { name: 'Start Project' }).click();
  await page.getByRole('button', { name: /Upload Field Data/i }).click();
  const projectSelect = page.locator('select').first();
  await projectSelect.locator('option').nth(1).waitFor({ state: 'attached', timeout: 15000 });
  const optionValues = await projectSelect.locator('option').evaluateAll(
    (opts) => opts.filter((o) => o.value).map((o) => o.value));
  await projectSelect.selectOption(optionValues[0]);
  await page.getByPlaceholder('e.g. 700').fill('1000');
  await page.getByPlaceholder('Latitude').fill('26.7501');
  await page.getByPlaceholder('Longitude').fill('67.7900');
  await page.locator('input[type=file]').setInputFiles(SAMPLE);

  // go offline and submit -> stored locally
  await context.setOffline(true);
  await page.getByRole('button', { name: /Save offline/i }).click();
  await expect(page.getByRole('heading', { name: /Saved offline/i })).toBeVisible();
  await expect(page.locator('.sync-pill')).toContainText(/1 queued/);

  // back online -> auto-sync runs the AI verification
  await context.setOffline(false);
  await expect(page.locator('.toast.success')).toContainText(/synced 1 offline field submission/i, { timeout: 90000 });
  await expect(page.locator('.sync-pill')).toHaveCount(0);
});

/* ---------- Notification preferences & saved searches ---------- */
test('user can toggle notification preferences and save a dashboard search', async ({ page }) => {
  await login(page, 'donor');
  await page.getByPlaceholder('Search projects…').fill('Dadu');
  await page.getByRole('button', { name: /Save this search/i }).click();
  await expect(page.locator('.toast')).toContainText(/saved/i);
  await expect(page.locator('.chip', { hasText: 'Dadu' }).first()).toBeVisible();

  await page.goto('/profile');
  await expect(page.getByText(/Notification preferences/i)).toBeVisible();
  const milestones = page.locator('label.switch', { hasText: 'Milestones' }).locator('input');
  const before = await milestones.isChecked();
  await page.locator('label.switch', { hasText: 'Milestones' }).click();
  await expect(page.locator('.toast')).toContainText(/preferences saved/i);
  expect(await milestones.isChecked()).toBe(!before);
  await page.locator('label.switch', { hasText: 'Milestones' }).click(); // restore
  await expect(page.locator('.chip', { hasText: 'Dadu' })).toBeVisible();
  // clean up the saved search
  await page.locator('.chip', { hasText: 'Dadu' }).locator('button.x').click();
});

/* ---------- Trust score trend + fraud-risk rating on the NGO profile ---------- */
test('NGO profile shows the trust score trend and fraud-risk badge', async ({ page }) => {
  await login(page, 'donor');
  await page.locator('.project-card').first().getByRole('link', { name: 'Details' }).click();
  await page.getByRole('link', { name: /Trust \d+\/100/ }).click();
  await expect(page.getByText(/Trust score trend/i)).toBeVisible();
  await expect(page.getByText(/fraud risk/i).first()).toBeVisible();
  await expect(page.locator('canvas').first()).toBeVisible();
});

/* ---------- Satellite overlay on maps ---------- */
test('maps offer a satellite imagery layer', async ({ page }) => {
  await login(page, 'donor');
  await page.locator('.project-card').first().getByRole('link', { name: 'Details' }).click();
  await expect(page.locator('.leaflet-container').first()).toBeVisible();
  await page.locator('.leaflet-control-layers').first().hover();
  await expect(page.getByText(/Satellite/).first()).toBeVisible();
});
