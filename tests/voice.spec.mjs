import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { test, expect, open } from './helpers.mjs';
import { everyLine } from '../tools/narrate/lines.mjs';

const SHORT = '#/story/silverroots-and-starlight';
const LONG = '#/story/the-dark-lord-of-destruction';
const controls = (page) => page.getByRole('group', { name: 'Play' });
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('aeterno.reading') ?? '{}'));

/** Listens in on the narrator: what it reads, and whether those words are on the page at that moment. */
async function listenIn(page, loud = 1) {
  await page.addInitScript((rate) => {
    window.heard = [];
    const Sound = window.Audio;
    const key = new Map(); // local address -> the recording it came from
    const get = window.fetch;
    window.fetch = async (url, ...rest) => { const response = await get(url, ...rest); if (/assets\/voice/.test(url)) { const blob = response.blob.bind(response); response.blob = async () => { const made = await blob(); made.from = url.split('/').pop().replace('.mp3', ''); return made; }; } return response; };
    const make = URL.createObjectURL;
    URL.createObjectURL = (blob) => { const url = make.call(URL, blob); key.set(url, blob.from); return url; };
    window.Audio = function Audio() {
      const sound = new Sound();
      window.sound = sound;
      if (rate !== 1) Object.defineProperty(sound, 'playbackRate', { set(value) { Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'playbackRate').set.call(sound, value * rate); } });
      const note = (type) => sound.addEventListener(type, () => {
        const said = key.get(sound.src);
        if (!said) return;
        const lines = [...document.querySelectorAll(`[data-say="${said}"]`)];
        const box = (each) => (each.querySelector('.caption') ?? each).getBoundingClientRect();
        const room = document.querySelector('#reader').clientHeight;
        window.heard.push({ type, said, lit: lines.some((each) => each.closest('.is-now')), seen: lines.some((each) => { const { top, bottom } = box(each); return type === 'playing' ? top >= 0 && top < room - 60 : bottom <= room && bottom > 0; }) });
      });
      note('playing'); note('ended');
      return sound;
    };
  }, loud);
}
const heard = (page) => page.evaluate(() => window.heard);

test('every line of every story has a recording, and no recording is left over', async () => {
  const stories = JSON.parse(readFileSync(new URL('../data/stories.json', import.meta.url), 'utf8'));
  const all = await everyLine();
  for (const { id, narrated } of stories) {
    expect(narrated, id).toBe(true);
    const made = JSON.parse(readFileSync(new URL(`../data/voice/${id}.json`, import.meta.url), 'utf8'));
    expect(new Set(Object.keys(made)), id).toEqual(new Set(all[id].map(({ key }) => key)));
    for (const [seconds, marks] of Object.values(made)) expect(seconds > 0.2 && marks[0][1] === 0 && marks.every(([share, at], index) => share <= 1 && at < seconds && (!index || at > marks[index - 1][1]))).toBe(true);
  }
});

test('every line on the page is matched with its recording', async ({ page }) => {
  const all = await everyLine();
  for (const [id, lines] of Object.entries(all)) {
    await open(page, `#/story/${id}`);
    await expect(page.locator('#story-title')).toBeVisible();
    expect(await page.locator('#reader .book [data-say], #reader .found [data-say]').evaluateAll((each) => each.map(({ dataset }) => dataset.say)), id).toEqual(lines.map(({ key }) => key));
    await page.goto('about:blank');
  }
});

test('the page is silent until the reader asks, and Play alone stays silent', async ({ page }) => {
  await listenIn(page);
  await open(page, LONG);
  await page.locator('.cover').getByRole('button', { name: 'Play' }).click();
  await page.waitForTimeout(3500);
  expect(await heard(page)).toEqual([]);
  expect(await page.evaluate(() => window.sound.src)).toBe('');
  await expect(page.getByRole('button', { name: 'Narrator' })).toHaveAttribute('aria-pressed', 'false');
});

test('Listen reads the lines in order, each while its words are lit and on the page', async ({ page }) => {
  test.setTimeout(120_000);
  await listenIn(page, 3);
  const [id, all] = ['the-dark-lord-of-destruction', await everyLine()];
  await open(page, LONG);
  await page.locator('.cover').getByRole('button', { name: 'Listen' }).click();
  await expect.poll(async () => (await heard(page)).filter(({ type }) => type === 'ended').length, { timeout: 100_000 }).toBeGreaterThanOrEqual(10);
  const now = await heard(page);
  const read = now.filter(({ type }) => type === 'playing').map(({ said }) => said);
  expect(read).toEqual(all[id].slice(0, read.length).map(({ key }) => key)); // none missed, none twice
  expect(now.filter(({ lit, seen }) => !lit || !seen)).toEqual([]);
});

test('on a small window the page follows the voice down a long passage', async ({ page }) => {
  test.setTimeout(90_000);
  await listenIn(page, 2);
  await page.setViewportSize({ width: 340, height: 440 });
  await open(page, '#/story/lucky-and-blues');
  await expect(page.locator('.column > p[data-line]').first()).toBeAttached();
  const long = await page.locator('.column > p[data-line]').evaluateAll((all) => all.findIndex((each) => each.offsetHeight > 580));
  expect(long).toBeGreaterThanOrEqual(0);
  await page.evaluate(() => { const store = JSON.parse(localStorage.getItem('aeterno.reading') ?? '{}'); localStorage.setItem('aeterno.reading', JSON.stringify({ ...store, narrate: true, motion: false })); });
  await page.reload();
  await page.locator('.column > p[data-line]').nth(long).evaluate((each) => { document.querySelector('#reader').scrollTop += each.getBoundingClientRect().top - 90; });
  await page.locator('.reader-bar .play-switch').evaluate((each) => each.click());
  const key = await page.locator('.column > p[data-line]').nth(long).getAttribute('data-say');
  await expect.poll(async () => (await heard(page)).filter(({ said, type }) => said === key && type === 'ended').length, { timeout: 60_000 }).toBe(1);
  expect((await heard(page)).filter(({ said, seen }) => said === key && !seen)).toEqual([]);
});

test('the voice stops with the page and goes on with it', async ({ page, isMobile }) => {
  await listenIn(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, LONG);
  await page.locator('.cover').getByRole('button', { name: 'Listen' }).click();
  const quiet = () => page.evaluate(() => window.sound.paused);
  await expect.poll(async () => (await heard(page)).length).toBeGreaterThan(0);
  for (let turn = 0; turn < 12 && (await page.locator('.is-now[data-line]').count()) === 0; turn += 1) await page.keyboard.press('ArrowRight');
  await expect.poll(quiet).toBe(false);
  await page.keyboard.press('Space');
  await expect.poll(quiet).toBe(true);
  const at = await page.evaluate(() => window.sound.currentTime);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.sound.currentTime)).toBe(at);
  await page.keyboard.press('Space');
  await expect.poll(quiet).toBe(false);
  await page.keyboard.press('ArrowRight'); // the line that was left is not heard under the next
  await expect.poll(() => page.evaluate(() => { const { said } = window.heard.at(-1); return Boolean(document.querySelector(`.is-now[data-say="${said}"], .is-now [data-say="${said}"]`)); })).toBe(true);
  if (!isMobile) {
    await page.mouse.move(300, 300);
    await page.mouse.wheel(0, 1500);
    await expect.poll(quiet).toBe(true);
    await page.getByRole('button', { name: 'Play on' }).click();
    await expect.poll(quiet, { timeout: 15_000 }).toBe(false);
  }
  await page.evaluate(() => { location.hash = '#/stories'; });
  await expect(page.locator('#reader')).toBeHidden();
  expect(await quiet()).toBe(true);
});

test('the narrator is turned on and off while Play runs, with its own volume, and both are kept', async ({ page, isMobile }) => {
  test.setTimeout(120_000);
  await listenIn(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, SHORT);
  await page.locator('.cover').getByRole('button', { name: 'Play' }).click();
  const voice = controls(page).getByRole('button', { name: 'Narrator' });
  await voice.click();
  await expect(voice).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await heard(page)).length, { timeout: 60_000 }).toBeGreaterThan(0);
  const { violations } = await new AxeBuilder({ page }).include('.player').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map(({ id }) => id)).toEqual([]);
  if (!isMobile) {
    const slider = controls(page).getByRole('slider', { name: 'Narrator volume' });
    await slider.fill('40');
    expect(await page.evaluate(() => window.sound.volume)).toBeCloseTo(0.4);
    await slider.focus();
    await page.keyboard.press('ArrowRight'); // turns up the sound, and not the page
    await expect(slider).toHaveValue('45');
  }
  await voice.click();
  await expect.poll(() => page.evaluate(() => window.sound.paused)).toBe(true);
  expect((await saved(page)).narrate).toBe(false);
  await voice.click();
  await page.reload();
  await page.locator('.reader-bar').getByRole('button', { name: 'Reading settings' }).click();
  await expect(page.getByRole('checkbox', { name: /Narrator/ })).toBeChecked();
  await expect(page.locator('.reader-menu').getByRole('slider', { name: 'Narrator volume' })).toHaveValue(isMobile ? '90' : '45');
  await page.getByRole('checkbox', { name: /Narrator/ }).uncheck();
  await expect(page.locator('.reader-menu .loudness')).toBeHidden();
});
