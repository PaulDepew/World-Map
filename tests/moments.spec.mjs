import AxeBuilder from '@axe-core/playwright';
import { test, expect, open, win } from './helpers.mjs';

const ring = (page) => page.locator('.quick');
const playing = (page) => expect(page.locator('.player').getByRole('button', { name: 'Pause' })).toBeVisible();
/** Start Play at the passage that hides a sketch behind these words. */
async function playAt(page, story, on) {
  await open(page, `#/story/${story}`);
  await page.getByRole('button', { name: on, exact: true }).evaluate((node) => { document.querySelector('#reader').scrollTop += node.closest('p').getBoundingClientRect().top - innerHeight * 0.225; });
  await page.locator('.reader-bar .play-switch').evaluate((node) => node.click());
}
async function playPainting(page, story, name) {
  await open(page, `#/story/${story}`);
  const painting = page.locator('.panorama', { has: page.locator(`img[src*="/${name}."]`) });
  await painting.evaluate((node) => {
    window.surges = 0;
    node.addEventListener('surge', () => { window.surges += 1; });
    document.querySelector('#reader').scrollTop += node.getBoundingClientRect().top + 60;
  });
  await page.locator('.reader-bar .play-switch').evaluate((node) => node.click());
  return painting;
}

for (const [kind, story, on] of [
  ['press', 'a-heart-that-loved-her', 'a salted fish'],
  ['time', 'lucky-and-blues', 'The harp struck up'],
  ['hold', 'a-heart-that-loved-her', 'one claw'],
  ['mash', 'the-great-hunt', 'a shard of it'],
  ['swipe', 'open-eyes', 'bent hairpin'],
  ['still', 'open-eyes', 'He did not answer them'],
]) for (const hand of ['keys', 'pointer']) test(`a drawing blooms: ${kind}, with ${hand}, and Play never stops`, async ({ page }) => {
  await playAt(page, story, on);
  await expect(ring(page)).toHaveAttribute('data-kind', kind);
  await win(page, hand);
  await expect(page.locator('.bloom img')).toBeVisible();
  await playing(page);
  await expect(page.getByRole('button', { name: on, exact: true })).toHaveClass(/is-caught/);
  await expect(page.locator('.bloom, .sparks')).toHaveCount(0, { timeout: 9000 }); // and it is tidied away by itself
  await playing(page);
});

test('the story goes on by itself when a moment is left alone', async ({ page }) => {
  await playAt(page, 'a-heart-that-loved-her', 'a salted fish');
  await expect(ring(page)).toBeVisible();
  const first = await page.locator('.is-now').first().elementHandle();
  await expect(ring(page)).toBeHidden({ timeout: 6000 });
  await expect(page.locator('.bloom')).toHaveCount(0);
  await playing(page);
  await expect.poll(() => first.evaluate((node) => node.classList.contains('is-now')), { timeout: 30_000 }).toBe(false);
  await playing(page);
});

test('a real press on the ring wins it, and is not taken for a tap that pauses', async ({ page }) => {
  await playAt(page, 'a-heart-that-loved-her', 'one claw');
  await expect(ring(page)).toHaveAttribute('data-phase', 'live');
  const { x, y, width, height } = await page.locator('.quick-key').boundingBox();
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await expect(page.locator('.bloom')).toBeVisible();
  await page.mouse.up(); // the ring has gone, and this lands on the page
  await page.waitForTimeout(200);
  await playing(page);
  await page.mouse.click(5, 300); // while this one is meant
  await expect(page.getByRole('button', { name: 'Play on' })).toBeVisible();
});

test('moments belong to Play: a reader alone never meets one, and a pause holds it', async ({ page }) => {
  await open(page, '#/story/a-heart-that-loved-her');
  const claw = page.getByRole('button', { name: 'one claw', exact: true });
  await claw.click();
  await expect(claw).toHaveAttribute('aria-expanded', 'true'); // at once
  await page.waitForTimeout(500);
  await expect(ring(page)).toBeHidden();
  await claw.click();
  await claw.evaluate((node) => { document.querySelector('#reader').scrollTop += node.closest('p').getBoundingClientRect().top - innerHeight * 0.225; });
  await page.locator('.reader-bar .play-switch').evaluate((node) => node.click());
  await expect(ring(page)).toHaveAttribute('data-phase', 'live');
  await page.keyboard.press('Space');
  await page.waitForTimeout(7000); // longer than it would have lasted
  await expect(ring(page)).toBeVisible();
  await page.keyboard.press('Space');
  await win(page);
  await expect(page.locator('.bloom')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.bloom, .sparks')).toHaveCount(0);
  await expect(ring(page)).toBeHidden();
});

test('a painting answers, while Play goes on', async ({ page }) => {
  const painting = await playPainting(page, 'lucky-and-blues', 'coin-flip');
  await expect(ring(page)).toHaveClass(/is-high/);
  await expect(painting.locator('.panorama-lines')).toContainText('took out a coin');
  await win(page);
  expect(await page.evaluate(() => window.surges)).toBe(1);
  await playing(page);
});

test('they can be turned off, and are off without movement', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('aeterno.reading', '{"moments":false}'); } catch { /* about:blank has no storage */ } });
  await playPainting(page, 'lucky-and-blues', 'coin-flip');
  await page.waitForTimeout(2500);
  await expect(ring(page)).toBeHidden();
  await page.keyboard.press('Escape');
  await page.locator('.reader-bar').getByRole('button', { name: 'Reading settings' }).evaluate((node) => node.click());
  await expect(page.getByRole('checkbox', { name: /^Quick moments/ })).not.toBeChecked();
  await page.addInitScript(() => { try { localStorage.clear(); } catch { /* the same */ } });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('about:blank');
  await playAt(page, 'a-heart-that-loved-her', 'one claw');
  await page.waitForTimeout(1500);
  await expect(ring(page)).toBeHidden();
});

test('the ring keeps off the words and the controls in every window, and passes the accessibility checks', async ({ page }) => {
  for (const [width, height] of [[320, 640], [412, 840], [1440, 860]]) {
    await page.setViewportSize({ width, height });
    await page.goto('about:blank');
    await playAt(page, 'open-eyes', 'bent hairpin');
    await expect(ring(page)).toHaveAttribute('data-phase', 'live');
    await page.keyboard.press('Space');
    const [a, words, controls] = await Promise.all([ring(page).boundingBox(), page.locator('p.is-now').last().boundingBox(), page.locator('.player').boundingBox()]);
    const apart = (b) => a.x >= b.x + b.width || b.x >= a.x + a.width || a.y >= b.y + b.height - 1 || b.y >= a.y + a.height - 1;
    expect(apart(words), `words at ${width}`).toBe(true);
    expect(apart(controls), `controls at ${width}`).toBe(true);
    expect(a.x).toBeGreaterThanOrEqual(0);
    expect(a.x + a.width).toBeLessThanOrEqual(width);
  }
  await page.waitForTimeout(500);
  const { violations } = await new AxeBuilder({ page }).include('.quick').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0].html.slice(0, 160)}`)).toEqual([]);
});
