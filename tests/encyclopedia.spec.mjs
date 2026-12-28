import { test, expect, open } from './helpers.mjs';

const entry = (page) => page.locator('#entry');

test('Caervaryn leads to the royal blood, the Oathbound and the full prayer, unfolded beside it', async ({ page }) => {
  await open(page, '#/place/caervaryn');
  await entry(page).getByRole('link', { name: /^The Caledon Blood/ }).click();
  await expect(page.locator('#tale')).toContainText('Starshine Gaze');
  await expect(entry(page)).toBeVisible();
  await entry(page).getByRole('link', { name: /^The Oathbound/ }).click();
  await page.locator('#tale').getByRole('link', { name: 'the Anointing of the Sworn' }).first().click();
  await expect(page).toHaveURL(/place\/caervaryn\/lore\/anointing$/);
  await expect(page.locator('#tale .response')).toHaveCount(9);
  await expect(page.locator('#tale')).toContainText('to a door that does not open.');
  await page.getByRole('link', { name: 'Open in the encyclopedia' }).click();
  await expect(page).toHaveURL(/#\/lore\/anointing$/);
  await expect(entry(page).getByRole('navigation', { name: 'Breadcrumb' })).toContainText('Crown and Kingdom');
  await page.goBack();
  await expect(page.locator('#tale')).toBeVisible();
});

test('the encyclopedia is browsed by category, filtered and searched', async ({ page }) => {
  await open(page, '#/encyclopedia');
  await entry(page).getByRole('link', { name: /^Faiths/ }).first().click();
  await expect(page).toHaveTitle('Faiths | Aeterno');
  await page.locator('#filter').fill('watcher');
  await expect(entry(page).locator('.item:visible')).toHaveCount(1);
  await entry(page).locator('.item:visible').click();
  await expect(page).toHaveTitle('The Watcher | Aeterno');
  await page.keyboard.press('/');
  await page.getByRole('combobox').fill('oathsworn');
  await expect(page.getByRole('option').first()).toContainText('Also called The Oathsworn');
  await page.keyboard.press('Enter');
  await expect(page).toHaveTitle('The Oathbound | Aeterno');
});

test('entries link back to the map', async ({ page }) => {
  await open(page, '#/lore/collegium-arcanum');
  await entry(page).getByRole('link', { name: /^Dimans A city in the sky/ }).click();
  await expect(page).toHaveTitle('Dimans | Aeterno');
  await expect(page.locator('.pin.is-open')).toHaveCount(1);
});

test('a story opens from its city, jumps between parts and warns the reader', async ({ page }) => {
  await open(page, '#/place/meren');
  await entry(page).getByRole('link', { name: /^From Shadows/ }).click();
  await expect(page).toHaveTitle('From Shadows | Aeterno');
  await expect(entry(page)).toContainText('Contains. Graphic violence.');
  await expect(entry(page)).toContainText('Lord Byrch reveled');
  await page.getByRole('link', { name: 'Part Three' }).click();
  await expect(page.locator('#part-3')).toBeFocused();
  await expect(page.locator('#part-3')).toBeInViewport();
  await page.goto('about:blank');
  await open(page, '#/story/the-great-hunt/4');
  await expect(page.locator('#part-4')).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Close entry' })).toBeInViewport({ ratio: 1 });
});

test('a story that cannot be fetched says so', async ({ page }) => {
  await open(page, '#/stories');
  await page.route('**/data/stories/open-eyes.json', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: 'not json' }));
  await page.evaluate(() => { console.error = () => {}; location.hash = '#/story/open-eyes'; });
  await expect(page.getByRole('alert').filter({ hasText: 'could not be opened' })).toBeVisible();
});
