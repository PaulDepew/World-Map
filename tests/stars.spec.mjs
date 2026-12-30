import AxeBuilder from '@axe-core/playwright';
import { seal } from '../tools/seal.mjs';
import { test, expect, open } from './helpers.mjs';

// The real names are not written anywhere in this repository, so these tests lock a folio of their own.
const DOT = Buffer.from('UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAgA0JaQAA3AA/vuUAAA=', 'base64');
const PAGE = { name: 'Testa’El', title: 'A folio for testing', rows: [['Kin', 'None']], body: ['It only exists in this test.'], ask: ['Why.'] };

async function withFolio(page) {
  const { seal: lock, bytes } = await seal(PAGE, [{ bytes: DOT, alt: 'A single dot.', caption: 'Dot.' }], [PAGE.name, 'The Other Name'], 1000);
  await page.route('**/data/stars.json', async (route) => {
    const response = await route.fetch();
    const chart = await response.json();
    chart.stars.find(({ id }) => id === 'crown').seal = lock;
    await route.fulfill({ response, json: chart });
  });
  await page.route('**/assets/sealed/crown.bin', (route) => route.fulfill({ body: bytes, contentType: 'application/octet-stream' }));
}
const say = async (page, name) => { await page.getByLabel('Its true name').fill(name); await page.keyboard.press('Enter'); };

test('a folio stays blank until its name is spoken, and stays open until it is sealed again', async ({ page }) => {
  await withFolio(page);
  await open(page, '#/lore/sealed-folios');
  await page.getByRole('button', { name: 'The Empty Crown' }).click();
  await expect(page.locator('.star-card')).toBeFocused();
  await say(page, 'somebody else');
  await expect(page.locator('.answer')).toHaveText('The seal holds.');
  await expect(page.locator('.folio-page')).toHaveCount(0);
  await say(page, ' testa el ');
  await expect(page.locator('.folio-name')).toHaveText('Testa’El');
  await expect(page.locator('.folio')).toContainText('It only exists in this test.');
  await expect(page.locator('.folio').getByRole('img', { name: 'A single dot.' })).toBeVisible();
  await page.waitForTimeout(4600); // until the runes have turned into words
  await expect(page.locator('.folio .rune, .folio .read')).toHaveCount(0);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0].html}`)).toEqual([]);
  await page.getByRole('button', { name: /Look closer/ }).click();
  await expect(page.locator('.look canvas')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.reload();
  await page.getByRole('button', { name: 'The Empty Crown' }).click();
  await expect(page.locator('.folio-name')).toHaveText('Testa’El');
  await page.getByRole('button', { name: 'Seal it again' }).click();
  await expect(page.getByLabel('Its true name')).toBeVisible();
  await page.getByRole('button', { name: 'The Loom' }).click();
  await expect(page.locator('.folio-page')).toHaveCount(0);
  await page.getByRole('button', { name: 'The Empty Crown' }).click();
  await say(page, 'other name');
  await expect(page.locator('.folio-name')).toBeVisible();
});

test('the chart can be used with the pointer, and one folio is missing from the shelf', async ({ page }) => {
  await open(page, '#/lore/sealed-folios');
  await page.locator('.constellation', { hasText: 'The Runaway Kite' }).click();
  await expect(page.locator('.star-card h3')).toHaveText('The Runaway Kite');
  await expect(page.getByRole('button', { name: 'The Runaway Kite' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.folio')).toContainText('not on the shelf');
  await expect(page.getByLabel('Its true name')).toHaveCount(0);
});

test('every real folio is locked, and nothing readable about it is sent', async ({ page, request }) => {
  await open(page, '#/lore/sealed-folios');
  const { stars } = await (await request.get('/data/stars.json')).json();
  const locked = stars.filter((star) => star.seal);
  expect(locked.length).toBeGreaterThan(15);
  for (const { id, seal: { rounds } } of locked) {
    expect(rounds).toBeGreaterThanOrEqual(600000);
    const body = await (await request.get(`/assets/sealed/${id}.bin`)).body();
    expect(body.includes('"body"') || body.includes('WEBP'), id).toBe(false);
  }
});

test('torn pages turn up in the entries that they belong to', async ({ page }) => {
  await open(page, '#/lore/tartarus');
  await expect(page.getByRole('complementary', { name: 'A torn page' })).toContainText('A pit does not need a lock.');
});

test('a sealed folio shows runes that say nothing', async ({ page }) => {
  await open(page, '#/lore/sealed-folios');
  await page.getByRole('button', { name: 'The Scribe' }).click();
  const runes = page.locator('.cipher p');
  await expect(runes.first()).toHaveCSS('font-family', /Aeterno Runes/);
  const once = await runes.allTextContents();
  await page.getByRole('button', { name: 'The Loom' }).click();
  await page.getByRole('button', { name: 'The Scribe' }).click();
  expect(await runes.allTextContents()).not.toEqual(once);
  expect(await page.evaluate(() => document.fonts.check('16px "Aeterno Runes"'))).toBe(true);
});
