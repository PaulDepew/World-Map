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

test('the runes on a folio can be worked out from the words that stand above it', async ({ page }) => {
  await open(page, '#/lore/sealed-folios');
  const { stars } = await page.evaluate(async () => (await fetch('data/stars.json')).json());
  const key = new Map();
  for (const { name, says, seal: lock } of stars) {
    if (!lock) continue;
    await page.locator('.star-list').getByRole('button', { name }).click();
    const runes = Array.from((await page.locator('.cipher-says').textContent()).replaceAll(' ', ''));
    const letters = Array.from(says.normalize('NFD').toLowerCase().replace(/[^a-z]/g, ''));
    expect(runes.length).toBe(letters.length);
    letters.forEach((letter, at) => { expect(key.get(runes[at]) ?? letter, `${name} uses a rune for two letters`).toBe(letter); key.set(runes[at], letter); });
  }
  expect(new Set(key.values()).size).toBe(key.size);
  for (const { name, runes } of stars) for (const rune of (runes ?? '').replaceAll(' ', '')) expect(key.has(rune), `a rune in the name of ${name} is never shown in its words`).toBe(true);
  expect(await page.evaluate(() => document.fonts.check('16px "Aeterno Runes"'))).toBe(true);
});

test('every star on the chart answers for itself', async ({ page }) => {
  await open(page, '#/lore/sealed-folios');
  await page.locator('.sky').evaluate((sky) => sky.scrollIntoView());
  const wrong = await page.evaluate(async () => {
    const { stars } = await (await fetch('data/stars.json')).json();
    const at = document.querySelector('.sky').getScreenCTM();
    return stars.flatMap(({ name, points }) => points.filter(([x, y]) => document.elementFromPoint(at.a * x + at.e, at.d * y + at.f)?.closest('.constellation')?.textContent !== name).map((point) => `${name} ${point}`));
  });
  expect(wrong).toEqual([]);
});

test('a word turns into runes and back once the site has been used for a while, and never for those who want no movement', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('aeterno.uses', '480'));
  await open(page, '#/lore/collegium-arcanum');
  const text = await page.locator('#entry').innerText();
  for (let count = 0; count < 4; count += 1) await page.keyboard.press('Shift');
  await expect(page.locator('.whisper').first()).toBeAttached({ timeout: 9000 });
  await expect(page.locator('.whisper')).toHaveCount(0, { timeout: 9000 });
  expect(await page.locator('#entry').innerText()).toBe(text);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await page.waitForSelector('#entry h2');
  for (let count = 0; count < 4; count += 1) await page.keyboard.press('Shift');
  await page.waitForTimeout(6000);
  await expect(page.locator('.whisper')).toHaveCount(0);
});
