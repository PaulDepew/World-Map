import { test, expect, open, settle } from './helpers.mjs';

const pin = (page, name) => page.locator('#map').getByRole('button', { name, exact: true });
const scaleWidth = (page) => page.evaluate(() => document.querySelector('#map .leaflet-image-layer:last-of-type').getBoundingClientRect().width);

test('hovering a city shows its lore and arms, and the card can be reached and dismissed', async ({ page }) => {
  await open(page);
  await pin(page, 'Dimans, city').hover();
  const card = page.locator('#card');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Dimans');
  await expect(card).toContainText('86,000');
  await expect(card).toContainText('House Dimans');
  await expect(card.locator('img')).toHaveAttribute('src', 'assets/sigils/dimans.svg');
  await card.hover();
  await page.waitForTimeout(300);
  await expect(card).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
});

test('hovering a region name shows the region and outlines it', async ({ page }) => {
  await open(page);
  const spot = await pin(page, 'The Grassbelly, region').evaluate((label) => {
    const box = label.getBoundingClientRect();
    for (let x = box.left; x < box.right; x += 4) for (let y = box.top; y < box.bottom; y += 4) if (document.elementFromPoint(x, y) === label) return [x + 2, y + 2];
    return null;
  });
  await page.mouse.move(...spot);
  await expect(page.locator('#card')).toContainText('The Grassbelly');
  await expect(page.locator('.region.is-hot')).toHaveCount(1);
  await page.mouse.move(700, 25);
  await expect(page.locator('#card')).toBeHidden();
  await expect(page.locator('.region.is-hot')).toHaveCount(0);
});

test('a place without lore says it is in process', async ({ page }) => {
  await open(page);
  await pin(page, 'Hyard, town').or(page.locator('.pin.is-stub').first()).first().hover();
  await expect(page.locator('#card')).toContainText('Entry in process.');
});

test('selecting a city opens its entry, and a tale unfolds beside it', async ({ page }) => {
  await open(page);
  await pin(page, 'Caervaryn, capital city').click();
  await expect(page).toHaveURL(/#\/place\/caervaryn$/);
  await expect(page).toHaveTitle('Caervaryn | Aeterno');
  const panel = page.locator('#panel');
  await expect(panel.getByRole('heading', { name: 'Caervaryn' })).toBeVisible();
  await page.waitForTimeout(300);
  const before = (await panel.boundingBox()).width;
  await panel.getByRole('link', { name: /The War of Petals/ }).click();
  await expect(page.locator('#tale')).toBeFocused();
  await page.waitForTimeout(350);
  expect((await panel.boundingBox()).width).toBeGreaterThan(before + 300);
  await page.keyboard.press('Escape');
  await expect(page.locator('#tale')).toBeHidden();
  await expect(panel.getByRole('link', { name: /The War of Petals/ })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(pin(page, 'Caervaryn, capital city')).toBeFocused();
});

test('the Back button retraces entries', async ({ page }) => {
  await open(page, '#/place/dimans');
  await page.locator('#entry').getByRole('link', { name: 'The Aerie' }).first().click();
  await expect(page).toHaveTitle('The Aerie | Aeterno');
  await page.goBack();
  await expect(page).toHaveTitle('Dimans | Aeterno');
});

test('the map zooms by button, wheel and key, stops at its limits, and pans by drag', async ({ page }) => {
  await open(page);
  const whole = await scaleWidth(page);
  await expect(page.locator('#zoom-out')).toBeDisabled();
  await page.locator('#zoom-in').click();
  await settle(page);
  const closer = await scaleWidth(page);
  expect(closer).toBeGreaterThan(whole * 1.3);
  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, -400);
  await settle(page);
  expect(await scaleWidth(page)).toBeGreaterThan(closer);
  const before = await pin(page, 'Caervaryn, capital city').boundingBox();
  await page.mouse.move(900, 700);
  await page.mouse.down();
  await page.mouse.move(760, 640, { steps: 8 });
  await page.waitForTimeout(250);
  await page.mouse.up();
  await settle(page);
  const after = await pin(page, 'Caervaryn, capital city').boundingBox();
  expect(Math.round(after.x - before.x)).toBeCloseTo(-140, -1);
  await expect(page.locator('#panel')).toBeHidden();
  for (let i = 0; i < 8 && await page.locator('#zoom-in').isEnabled(); i += 1) { await page.locator('#zoom-in').click(); await settle(page); }
  await expect(page.locator('#zoom-in')).toBeDisabled();
  await page.locator('#zoom-fit').click();
  await settle(page);
  expect(await scaleWidth(page)).toBeCloseTo(whole, 0);
  await page.locator('#map').focus();
  await page.keyboard.press('+');
  await settle(page);
  expect(await scaleWidth(page)).toBeGreaterThan(whole);
});

test('sigils appear close up and can be turned off, and borders can be turned on', async ({ page }) => {
  await open(page, '#/place/caervaryn');
  await expect(page.locator('.pin.is-open .pin-arms')).toBeVisible();
  await page.locator('#toggle-arms').click();
  await expect(page.locator('.pin.is-open .pin-arms')).toBeHidden();
  await page.locator('#toggle-borders').click();
  await expect(page.locator('#map')).toHaveClass(/show-borders/);
});

test('the keyboard can walk the map', async ({ page }) => {
  await open(page);
  await page.locator('#map').focus();
  await page.keyboard.press('Tab');
  await expect(pin(page, 'Caervaryn, capital city')).toBeFocused();
  await expect(page.locator('#card')).toContainText('Caervaryn');
  await page.keyboard.press('ArrowRight');
  await expect(pin(page, 'Caervaryn, capital city')).not.toBeFocused();
  const name = (await page.locator(':focus').getAttribute('aria-label')).split(',')[0];
  await page.keyboard.press('Enter');
  await expect(page).toHaveTitle(`${name} | Aeterno`);
});

test('search finds places, aliases, houses and tales', async ({ page }) => {
  await open(page);
  await page.keyboard.press('/');
  const box = page.getByRole('combobox');
  await expect(box).toBeFocused();
  await box.fill('cloudmonte');
  await expect(page.getByRole('option').first()).toContainText('Also called Cloudmonte');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveTitle('Dimans | Aeterno');
  await box.fill('war of petals');
  await page.getByRole('option').first().click();
  await expect(page.locator('#tale')).toBeVisible();
  await box.fill('redhart');
  await page.keyboard.press('Enter');
  await expect(page.locator('.house.is-target')).toContainText('House Redhart');
  await box.fill('zzzz');
  await expect(page.getByRole('option')).toContainText('Nothing in the atlas');
});

test('the index filters', async ({ page }) => {
  await open(page, '#/index');
  await page.locator('#filter').fill('tarlie');
  await expect(page.locator('#entry .item:visible')).toHaveCount(1);
  await page.locator('#filter').fill('zzz');
  await expect(page.locator('#entry')).toContainText('Nothing by that name');
});

test('hostile or broken addresses are harmless', async ({ page }) => {
  await page.addInitScript(() => { window.alert = () => { window.breached = true; }; });
  for (const bad of ['#/place/%3Cimg%20src=x%20onerror=alert(1)%3E', '#/place/constructor', '#/house/__proto__', '#/tale/toString', '#/lore/__proto__', '#/story/constructor', '#/story/the-wall/99', '#/place/dimans/lore/%3Cscript%3E', '#/encyclopedia/hasOwnProperty', '#/%E0%A4%A', '#/place/dimans/tale/nope', '#/region']) {
    await page.goto('about:blank');
    await open(page, bad);
    expect(await page.evaluate(() => window.breached)).toBeUndefined();
  }
  await page.getByRole('combobox').fill('<img src=x onerror=alert(1)>');
  await expect(page.locator('#search-results img')).toHaveCount(0);
});

test('the hover card stays on screen for every place', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page);
  await page.keyboard.press('Tab');
  const count = await page.locator('#map [role="button"]').count();
  const off = await page.evaluate(async () => {
    const out = [];
    const stage = document.querySelector('#stage').getBoundingClientRect();
    for (const target of document.querySelectorAll('#map [role="button"]')) {
      target.focus();
      const card = document.querySelector('#card').getBoundingClientRect();
      if (!card.height || card.left < stage.left || card.right > stage.right || card.top < stage.top || card.bottom > stage.bottom) out.push(target.getAttribute('aria-label'));
    }
    return out;
  });
  expect(count).toBeGreaterThan(110);
  expect(off).toEqual([]);
});
