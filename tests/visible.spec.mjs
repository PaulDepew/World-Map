import { readFileSync } from 'node:fs';
import { test, expect, open, settle } from './helpers.mjs';

const places = JSON.parse(readFileSync(new URL('../data/places.json', import.meta.url)));
const clear = (page) => page.evaluate(() => {
  const pin = document.querySelector('.pin.is-open').getBoundingClientRect();
  const panel = document.querySelector('#panel').getBoundingClientRect();
  const stage = document.querySelector('#stage').getBoundingClientRect();
  const x = pin.x + pin.width / 2;
  const y = pin.y + pin.height / 2;
  const beside = innerWidth > 860 ? x < panel.left : y < panel.top;
  return beside && x > stage.left && y > stage.top && y < stage.bottom;
});

const edges = ['x', 'y'].flatMap((axis) => { const sorted = [...places].sort((a, b) => a[axis] - b[axis]); return [sorted[0], sorted.at(-1)]; });

for (const place of [...new Set(edges)]) {
  test(`a direct link to ${place.name} shows it clear of the panel, before and after zooming`, async ({ page }) => {
    await open(page, `#/place/${place.id}`);
    expect(await clear(page)).toBe(true);
    await page.locator('#zoom-in').click();
    await settle(page);
    expect(await clear(page)).toBe(true);
  });
}

test('a place stays in view when a tale unfolds', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'tales fill the screen on phones');
  const place = places.filter(({ tales }) => tales?.length).sort((a, b) => b.x - a.x)[0];
  await open(page, `#/place/${place.id}`);
  await page.locator(`#entry a[href*="/tale/"]`).first().click();
  await settle(page);
  expect(await clear(page)).toBe(true);
});
