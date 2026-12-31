import AxeBuilder from '@axe-core/playwright';
import { test, expect, open } from './helpers.mjs';

const top = (page) => page.locator('#reader').evaluate((node) => Math.round(node.scrollTop));
const controls = (page) => page.getByRole('group', { name: 'Play' });
const begin = async (page, route = '#/story/the-dark-lord-of-destruction') => {
  await open(page, route);
  await page.locator('.cover').getByRole('button', { name: 'Play' }).click();
  await expect(controls(page)).toBeVisible();
};

test('Play is only ever started by the reader, and only where there are drawings', async ({ page }) => {
  await open(page, '#/story/ballad');
  await page.waitForTimeout(1500);
  expect(await top(page)).toBe(0);
  await expect(controls(page)).toBeHidden();
  await page.route('**/data/stories.json', async (route) => { // a story that has no drawings yet
    const stories = await (await route.fetch()).json();
    delete stories.find(({ id }) => id === 'silverroots-and-starlight').drawings;
    await route.fulfill({ json: stories });
  });
  await page.goto('about:blank');
  await open(page, '#/story/silverroots-and-starlight');
  await expect(page.getByRole('link', { name: 'Begin' })).toBeVisible();
  await expect(page.locator('.play-switch')).toHaveCount(0);
});

test('Play turns the page, a tap pauses it, and it goes on from there', async ({ page }) => {
  await begin(page);
  await expect(page.locator('#part-1')).toHaveClass(/is-now/);
  await expect(page.locator('.book [data-line]').first()).toHaveClass(/is-now/, { timeout: 9000 }); // by itself
  await page.mouse.click(5, 300);
  await expect(page.getByRole('button', { name: 'Play on' })).toBeVisible();
  await page.waitForTimeout(300);
  const held = await top(page);
  await page.waitForTimeout(1200);
  expect(await top(page)).toBe(held);
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await page.getByRole('button', { name: 'On to the next passage' }).click();
  await expect.poll(() => top(page)).toBeGreaterThan(held + 50);
});

test('scrolling takes the page back at once, and Play picks up where the reader went', async ({ page, isMobile }) => {
  test.skip(isMobile, 'there is no wheel on a phone');
  await begin(page, '#/story/open-eyes');
  await page.waitForTimeout(2600);
  await page.mouse.move(400, 400);
  await page.mouse.wheel(0, 2600);
  await expect(page.getByRole('button', { name: 'Play on' })).toBeVisible();
  await page.waitForTimeout(500);
  const went = await top(page);
  await page.waitForTimeout(900);
  expect(await top(page)).toBe(went);
  await page.getByRole('button', { name: 'Play on' }).click();
  await page.waitForTimeout(1500);
  expect(Math.abs((await top(page)) - went)).toBeLessThan(700);
  await expect(page.locator('.is-now').first()).toBeInViewport();
});

test('Play can be turned off while it runs, by button, key or leaving', async ({ page }) => {
  await begin(page);
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'Turn off Play' }).click();
  await expect(controls(page)).toBeHidden();
  await page.waitForTimeout(300);
  const still = await top(page);
  await page.waitForTimeout(2500);
  expect(await top(page)).toBe(still);
  await expect(page.locator('.is-now, .is-playing')).toHaveCount(0);
  const again = page.locator('.reader-bar').getByRole('button', { name: 'Play the story' });
  await again.click();
  await expect(controls(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(controls(page)).toBeHidden();
  await expect(page).toHaveURL(/the-dark-lord-of-destruction$/); // Escape ended Play, and not the story
  await again.click();
  await page.evaluate(() => { location.hash = '#/stories'; });
  await expect(page.locator('#reader')).toBeHidden();
  await page.evaluate(() => { location.hash = '#/story/ballad'; });
  await expect(page.locator('.cover')).toBeVisible();
  await expect(controls(page)).toBeHidden();
});

test('the pace is chosen, learned and kept', async ({ page }) => {
  await begin(page);
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('aeterno.reading') ?? '{}'));
  await page.getByRole('button', { name: 'Pace: normal. Change it' }).click();
  await expect(page.getByRole('button', { name: 'Pace: fast. Change it' })).toBeVisible();
  await expect.poll(() => page.locator('.player-line').evaluate((line) => line.getAnimations().length)).toBe(1);
  await page.getByRole('button', { name: 'On to the next passage' }).click();
  expect((await saved()).tune).toBeGreaterThan(1);
  await page.reload();
  await page.locator('.reader-bar').getByRole('button', { name: 'Reading settings' }).click();
  await expect(page.getByRole('radio', { name: 'Fast' })).toBeChecked();
  await page.getByRole('radio', { name: 'Slow' }).check();
  expect(await saved()).toMatchObject({ pace: 'slow', tune: 1 });
});

test('Play works without movement, ends by itself, and passes the accessibility checks', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await begin(page, '#/story/ballad');
  await expect(page.getByRole('button', { name: 'Pause' })).toBeFocused();
  for (let turn = 0; turn < 3; turn += 1) await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await page.waitForTimeout(600); // the lines around the passage finish dimming
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0].html.slice(0, 160)}`)).toEqual([]);
  for (let turn = 0; turn < 200 && await controls(page).isVisible(); turn += 1) await page.keyboard.press('ArrowRight');
  await expect(controls(page)).toBeHidden();
  await expect(page.locator('.leaf-out h3').first()).toBeFocused();
});

test('nothing on the page moves when pictures load, and Play is not interrupted by them', async ({ page }) => {
  await open(page, '#/story/ballad');
  const tall = () => page.locator('#reader').evaluate((node) => node.scrollHeight);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  const before = await tall();
  await page.locator('#reader .art img').evaluateAll((all) => Promise.all(all.map((image) => { image.loading = 'eager'; return image.decode(); })));
  expect(Math.abs((await tall()) - before)).toBeLessThan(3);
  await page.addInitScript(() => { try { localStorage.setItem('aeterno.reading', '{"pace":"fast","tune":1.8}'); } catch { /* about:blank has no storage */ } });
  await page.goto('about:blank');
  await begin(page, '#/story/lucky-and-blues');
  await page.waitForTimeout(12_000);
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  expect(await page.locator('.is-now').first().evaluate((node) => node.matches('.part-title'))).toBe(false);
});

test('Play runs at one and a half times the unhurried speed, in every part of it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // so that the page is there at once, and only the rests are measured
  await begin(page, '#/story/from-shadows');
  const line = page.locator('.player-line');
  const rest = () => line.evaluate((node) => node.getAnimations()[0]?.effect.getTiming().duration ?? 0);
  await expect.poll(rest).toBeCloseTo(1900 / 1.5, 0); // a chapter title
  await page.getByRole('button', { name: 'On to the next passage' }).click();
  await expect.poll(async () => page.locator('p.is-now').count()).toBeGreaterThan(0);
  const pace = await page.evaluate(() => {
    const words = [...document.querySelectorAll('p.is-now')].reduce((sum, node) => sum + node.textContent.trim().split(/\s+/).length, 0);
    return words / (document.querySelector('.player-line').getAnimations()[0].effect.getTiming().duration / 60_000);
  });
  expect(pace).toBeGreaterThan(260);
  expect(pace).toBeLessThan(360);
});

test('Play stops once the words have gone, to look at the whole of a painting', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the same on a phone');
  await open(page, '#/story/ballad');
  await page.locator('.panorama.is-silent').first().evaluate((node) => node.scrollIntoView());
  await page.locator('.reader-bar').getByRole('button', { name: 'Play the story' }).click();
  await expect(page.locator('.panorama.is-silent .art.is-now')).toHaveCount(1);
  await page.getByRole('button', { name: 'On to the next passage' }).click();
  await expect(page.locator('.panorama.is-silent .panorama-end.is-now')).toHaveCount(1);
  await expect.poll(() => page.locator('.panorama-end.is-now').evaluate((node) => Math.round((100 * (node.getBoundingClientRect().bottom - innerHeight)) / innerHeight))).toBe(79); // in the middle of the hold
});

test('Play can go back to the beginning, and return from there if that was a mistake', async ({ page }) => {
  await begin(page, '#/story/open-eyes/2');
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('aeterno.reading') ?? '{}').tune ?? 1);
  await page.locator('#part-2').evaluate((node) => node.scrollIntoView());
  await expect(page.getByRole('button', { name: 'Play on' })).toBeVisible();
  await page.getByRole('button', { name: 'Play on' }).click();
  await expect(page.locator('#part-2')).toHaveClass(/is-now/);
  const tune = await saved();
  const again = controls(page).getByRole('button', { name: 'Back to the beginning' });
  await again.click();
  await expect(page.locator('#part-1')).toHaveClass(/is-now/);
  await expect(page.locator('#part-1')).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible(); // it plays on by itself
  await expect(page.locator('.book [data-line]').first()).toHaveClass(/is-now/, { timeout: 9000 });
  expect(await saved()).toBe(tune); // and it is not taken for a sign that the pace is wrong
  await controls(page).getByRole('button', { name: 'Return to where you were' }).click();
  await expect(page.locator('#part-2')).toHaveClass(/is-now/);
  await expect(page.locator('#part-2')).toBeInViewport();
  await page.keyboard.press('Home');
  await expect(page.locator('#part-1')).toHaveClass(/is-now/);
  for (let turn = 0; turn < 6; turn += 1) await page.keyboard.press('ArrowRight');
  await expect(again).toBeVisible(); // having read on, the old place is let go
});

test('the controls of Play fit on the smallest phones', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await begin(page);
  for (const button of await controls(page).getByRole('button').all()) {
    const { x, width, height } = await button.boundingBox();
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x + width).toBeLessThanOrEqual(320);
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(36);
  }
});
