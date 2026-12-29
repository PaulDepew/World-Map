import { readFileSync } from 'node:fs';
import { test, expect, open } from './helpers.mjs';

const read = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url)));

test('every entry and tale opens, with no missing text, and nothing overflows sideways', async ({ page }) => {
  test.setTimeout(400_000);
  await open(page);
  const routes = [
    ...['index', 'encyclopedia', 'stories', 'chronicle', 'houses', 'kingdom', 'about'].map((view) => [`#/${view}`]),
    ...read('places').map(({ id, name }) => [`#/place/${id}`, name]),
    ...read('regions').map(({ id, name }) => [`#/region/${id}`, name]),
    ...read('houses').map(({ id, name }) => [`#/house/${id}`, name]),
    ...read('atlas').categories.map(({ id, name }) => [`#/encyclopedia/${id}`, name]),
    ...read('lore').map(({ id, name }) => [`#/lore/${id}`, name]),
    ...read('stories').map(({ id, title }) => [`#/story/${id}`, title]),
    ...read('tales').map(({ id, title }) => [`#/chronicle/tale/${id}`, title]),
  ];
  for (const [hash, title] of routes) {
    await page.evaluate((to) => { location.hash = to; }, hash);
    if (title) await expect(page, hash).toHaveTitle(`${title} | Aeterno`);
    if (hash.startsWith('#/story/')) await expect(page.locator('#reader .part').first()).toBeAttached();
    const state = await page.locator(hash.startsWith('#/story/') ? '#reader' : '#panel').evaluate((panel) => ({
      text: panel.innerText,
      wide: [...(panel.id === 'reader' ? [document.documentElement] : panel.querySelectorAll('.leaf:not([hidden])'))].some((leaf) => leaf.clientWidth && leaf.scrollWidth > leaf.clientWidth + 1),
    }));
    expect(state.text, hash).not.toMatch(/undefined|null|NaN|\[object/);
    expect(state.wide, `${hash} overflows`).toBe(false);
  }
});

test('every link inside the atlas leads somewhere real, and related pages link both ways', async ({ page }) => {
  test.setTimeout(400_000);
  await open(page);
  const names = { place: 'places', region: 'regions', house: 'houses', tale: 'tales', lore: 'lore', story: 'stories' };
  const known = Object.fromEntries(Object.entries(names).map(([type, file]) => [type, new Set(read(file).map(({ id }) => id))]));
  known.encyclopedia = new Set(read('atlas').categories.map(({ id }) => id));
  const pages = ['place', 'region', 'lore', 'story'].flatMap((type) => [...known[type]].map((id) => `${type}/${id}`));
  const stories = new Map(read('stories').map(({ id, title }) => [id, title]));
  const links = new Map();
  for (const hash of pages) {
    await page.evaluate((to) => { location.hash = to; }, `#/${hash}`);
    const frame = hash.startsWith('story/') ? '#reader' : '#entry';
    await expect(page.locator(hash.startsWith('story/') ? '#reader .afterword' : '#entry h2').first()).toBeAttached();
    if (hash.startsWith('story/')) await expect(page.locator('#story-title')).toHaveText(stories.get(hash.slice(6)));
    const hrefs = await page.locator(`${frame} a[href^="#/"]`).evaluateAll((all) => all.map((link) => decodeURIComponent(link.getAttribute('href').slice(2))));
    const leads = new Set();
    for (const href of hrefs) {
      const parts = href.split('/');
      for (let at = 0; at < parts.length - 1; at += 2) if (known[parts[at]]) { expect(known[parts[at]].has(parts[at + 1]), `${hash} links to ${href}`).toBe(true); leads.add(`${parts[at]}/${parts[at + 1]}`); }
    }
    links.set(hash, leads);
  }
  const oneWay = [];
  for (const [from, leads] of links) for (const to of leads) if (!(from.startsWith('story/') && to.startsWith('story/')) && links.has(to) && !links.get(to).has(from)) oneWay.push(`${from} > ${to}`);
  expect(oneWay).toEqual([]);
});
