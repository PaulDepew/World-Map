import { test, expect, open } from './helpers.mjs';

test('tapping a city opens a sheet, a tale replaces it, and Back returns', async ({ page }) => {
  await open(page);
  await page.locator('#map').getByRole('button', { name: 'Caervaryn, capital city' }).tap();
  await expect(page.locator('#card')).toBeHidden();
  await expect(page.locator('#entry')).toContainText('Caervaryn');
  await page.locator('#entry').getByRole('link', { name: /The War of Petals/ }).tap();
  await expect(page.locator('#tale')).toBeVisible();
  await expect(page.locator('#entry')).toBeHidden();
  await page.getByRole('button', { name: 'Back to Caervaryn' }).tap();
  await expect(page.locator('#entry')).toBeVisible();
  await page.getByRole('button', { name: 'Close entry' }).tap();
  await expect(page.locator('#panel')).toBeHidden();
  await expect(page.locator('#zoom-in')).toBeEnabled();
  await page.locator('#zoom-in').tap();
});

test('the page itself never scrolls', async ({ page }) => {
  await open(page, '#/index');
  expect(await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight])).toEqual([0, 0]);
});
