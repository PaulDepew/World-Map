import { test, expect, open, settle } from './helpers.mjs';

const pin = (page, name) => page.locator(`#map [aria-label^="${name},"]`);

test('sweeping across the map opens nothing; resting does', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    window.opened = 0;
    const card = document.querySelector('#card');
    new MutationObserver(() => { if (!card.hidden) window.opened += 1; }).observe(card, { attributes: true, attributeFilter: ['hidden'] });
  });
  for (const y of [360, 420, 480, 560]) {
    await page.mouse.move(120, y);
    for (let x = 120; x <= 1380; x += 14) await page.mouse.move(x, y);
  }
  await page.mouse.move(700, 25);
  expect(await page.evaluate(() => window.opened)).toBe(0);
  await pin(page, 'Dimans').hover();
  await expect(page.locator('#card')).toContainText('Dimans');
});

test('zooming under a still pointer does not open cards, and moving again does', async ({ page }) => {
  await open(page);
  await pin(page, 'Fivepoints').hover();
  await expect(page.locator('#card')).toBeVisible();
  for (let i = 0; i < 5; i += 1) { await page.mouse.wheel(0, -60); await page.waitForTimeout(120); }
  await settle(page);
  await page.waitForTimeout(700);
  await expect(page.locator('#card')).toBeHidden();
  await pin(page, 'Appleton').hover();
  await expect(page.locator('#card')).toContainText('Appleton');
});

test('picking a city in plain sight does not move the map', async ({ page }) => {
  await open(page);
  const before = await pin(page, 'Dimans').boundingBox();
  await pin(page, 'Dimans').click();
  await settle(page);
  expect(await pin(page, 'Dimans').boundingBox()).toEqual(before);
});

test('a city picked under the panel slides clear of it', async ({ page }) => {
  await open(page);
  await pin(page, 'Palace of Dawn').click();
  await settle(page);
  const panel = await page.locator('#panel').boundingBox();
  expect((await pin(page, 'Palace of Dawn').boundingBox()).x).toBeLessThan(panel.x);
});

test('close buttons stay in reach at the bottom of a long entry and tale', async ({ page }) => {
  await open(page, '#/place/caervaryn/tale/war-of-petals');
  for (const [leaf, name] of [['#tale', 'Close tale'], ['#entry', 'Close entry']]) {
    await page.locator(leaf).evaluate((node) => { node.scrollTop = node.scrollHeight; });
    const button = page.getByRole('button', { name });
    await expect(button).toBeInViewport({ ratio: 1 });
    await button.click();
    await expect(page.locator(leaf)).toBeHidden();
  }
});

test('close buttons stay in reach on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '#/place/caervaryn/tale/war-of-petals');
  await page.locator('#tale').evaluate((node) => { node.scrollTop = node.scrollHeight; });
  await expect(page.getByRole('button', { name: 'Back to Caervaryn' })).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Close tale' }).click();
  await page.locator('#entry').evaluate((node) => { node.scrollTop = node.scrollHeight; });
  await expect(page.getByRole('button', { name: 'Close entry' })).toBeInViewport({ ratio: 1 });
});
