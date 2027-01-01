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

const LINE = 'Maren%20Vale~hydor~salt~wave~wave2~0';

test('a character from the quizzes walks onto the table, and is still there next time', async ({ page }) => {
  test.setTimeout(400_000);
  const errors = [];
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(`/#/travel/${LINE}`);
  const table = page.frameLocator('#table');
  await expect(table.locator('#maker')).toBeVisible({ timeout: 200_000 });
  await expect(page).toHaveURL(/#\/$/);
  await expect(table.locator('#mk-plate')).toContainText('Maren Vale');
  await expect(table.locator('#mk-plate')).toContainText('Saltlicks');
  await table.locator('#mk-go').click();
  await expect(table.locator('#maker')).toBeHidden();
  await expect(table.locator('#n-maker')).toHaveText('Maren Vale');
  await page.reload();
  await page.getByRole('button', { name: 'Living 3D' }).click();
  await expect(table.locator('#n-maker')).toHaveText('Maren Vale', { timeout: 200_000 });
  await expect(table.locator('#maker')).toBeHidden();
  expect(errors).toEqual([]);
});

test.describe('where the table cannot be drawn', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 780 } });
  test('a traveler is given a link for a computer', async ({ page }) => {
    await page.goto(`/#/travel/${LINE}`);
    const dialog = page.getByRole('dialog', { name: 'Your traveler needs a bigger table' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('link')).toHaveAttribute('href', new RegExp(`#/travel/${LINE}$`));
    await dialog.getByRole('button', { name: 'Explore the chart' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('#table')).toBeHidden();
  });
});
