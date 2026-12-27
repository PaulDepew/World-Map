import { readFileSync } from 'node:fs';
import { test, expect, open } from './helpers.mjs';

const read = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url)));

test('every entry and tale opens, with no missing text, and nothing overflows sideways', async ({ page }) => {
  test.setTimeout(240_000);
  await open(page);
  const routes = [
    ...['index', 'chronicle', 'houses', 'kingdom', 'about'].map((view) => [`#/${view}`]),
    ...read('places').map(({ id, name }) => [`#/place/${id}`, name]),
    ...read('regions').map(({ id, name }) => [`#/region/${id}`, name]),
    ...read('houses').map(({ id, name }) => [`#/house/${id}`, name]),
    ...read('tales').map(({ id, title }) => [`#/chronicle/tale/${id}`, title]),
  ];
  for (const [hash, title] of routes) {
    await page.evaluate((to) => { location.hash = to; }, hash);
    if (title) await expect(page, hash).toHaveTitle(`${title} | Aeterno`);
    const state = await page.locator('#panel').evaluate((panel) => ({
      text: panel.innerText,
      wide: [...panel.querySelectorAll('.leaf:not([hidden])')].some((leaf) => leaf.clientWidth && leaf.scrollWidth > leaf.clientWidth + 1),
    }));
    expect(state.text, hash).not.toMatch(/undefined|null|NaN|\[object/);
    expect(state.wide, `${hash} overflows`).toBe(false);
  }
});
