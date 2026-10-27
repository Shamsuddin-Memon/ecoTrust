import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'url';
import path from 'path';
import { login, uniq } from './helpers';

const SAMPLE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'sample-data', 'plantation-site-1.jpg');

test('NGO creates a project, sees confirmation, and lands on My Projects', async ({ page }) => {
  await login(page, 'ngo');
  await page.getByRole('link', { name: 'Start Project' }).click();
  await expect(page.getByRole('button', { name: /Create New Project/i })).toBeVisible();

  const title = uniq('PW New Project');
  await page.getByPlaceholder('e.g. Save Dadu Reforestation Drive').fill(title);
  await page.getByPlaceholder('What will this project achieve?').fill('Automated Playwright test project.');
  await page.getByPlaceholder('500000').fill('300000');
  await page.getByRole('button', { name: 'Create Project' }).click();

  // clear confirmation: toast + navigation + project visible
  await expect(page.locator('.toast')).toContainText(/created/i);
  await expect(page).toHaveURL(/\/my-projects/);
  await expect(page.getByText(title)).toBeVisible();
});

test('duplicate project title is blocked in the UI', async ({ page }) => {
  await login(page, 'ngo');
  await page.getByRole('link', { name: 'Start Project' }).click();
  // "Save Dadu Reforestation Drive" already exists in the seed for this NGO
  await page.getByPlaceholder('e.g. Save Dadu Reforestation Drive').fill('Save Dadu Reforestation Drive');
  await expect(page.getByText(/already have a project with this title/i)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create Project' })).toBeDisabled();
});

test('field-data upload runs AI verification and shows detected tree count + map', async ({ page }) => {
  await login(page, 'ngo');
  await page.getByRole('link', { name: 'Start Project' }).click();
  await page.getByRole('button', { name: /Upload Field Data/i }).click();

  // choose an approved project (first real option)
  const projectSelect = page.locator('select').first();
  await expect(projectSelect).toBeVisible();
  await projectSelect.locator('option').nth(1).waitFor({ state: 'attached', timeout: 15000 });
  const optionValues = await projectSelect.locator('option').evaluateAll(
    (opts) => opts.filter((o) => o.value).map((o) => o.value));
  await projectSelect.selectOption(optionValues[0]);

  await page.getByPlaceholder('e.g. 700').fill('700');
  await page.getByPlaceholder('Latitude').fill('26.7301');
  await page.getByPlaceholder('Longitude').fill('67.7772');

  // GPS map preview appears once coordinates are valid
  await expect(page.locator('.leaflet-container').first()).toBeVisible();

  await page.locator('input[type=file]').setInputFiles(SAMPLE);
  await page.getByRole('button', { name: /Run AI Verification/i }).click();

  // AI result card must appear with a detected tree count
  const result = page.getByTestId('ai-result');
  await expect(result).toBeVisible({ timeout: 60000 });
  await expect(result.locator('.label', { hasText: 'AI Detected' })).toBeVisible();
  await expect(result.locator('.label', { hasText: 'Confidence' })).toBeVisible();
  // annotated detection image is rendered
  await expect(result.locator('img.evidence-img')).toBeVisible();
});

test('NGO can record a survival follow-up on an approved plantation', async ({ page }) => {
  await login(page, 'ngo');
  await page.getByRole('link', { name: 'My Projects' }).click();
  const recordBtn = page.getByRole('button', { name: /Record survival/i }).first();
  await expect(recordBtn).toBeVisible();
  await recordBtn.click();
  await page.getByRole('spinbutton').fill('500');
  await page.getByRole('button', { name: 'Save Record' }).click();
  await expect(page.locator('.toast')).toContainText(/survival/i);
});
