import { test, expect } from '@playwright/test';

test('the living table is fetched only when asked for, and shares what is open', async ({ page }) => {
  test.setTimeout(240_000);
  const asked = [];
  page.on('request', (request) => { if (request.url().includes('/table/')) asked.push(request.url()); });
  const errors = [];
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/#/place/meren');
  await expect(page.locator('#dimension')).toBeVisible();
  expect(asked).toEqual([]);
  await page.getByRole('button', { name: 'Living 3D' }).click();
  const table = page.frameLocator('#table');
  await expect(table.locator('body')).toHaveClass(/ready/, { timeout: 200_000 });
  await expect(page.locator('#entry h2, #entry h1').first()).toContainText('Meren');
  const inside = page.frames().find((frame) => frame.url().includes('/table/'));
  await inside.evaluate(() => window.aeterno.actions.choose('cicero'));
  await expect(page).toHaveURL(/#\/place\/cicero$/);
  await page.getByRole('button', { name: 'Chart' }).click();
  await expect(page.locator('#table')).toBeHidden();
  await expect(page.locator('.target.is-open, .is-open').first()).toBeVisible();
  expect(errors).toEqual([]);
});
