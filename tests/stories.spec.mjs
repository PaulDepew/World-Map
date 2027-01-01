import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { test, expect, open, letFilmsRun } from './helpers.mjs';

const read = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url)));
const reader = (page) => page.locator('#reader');

test('a story opens from its city, over everything else, and gives the map back', async ({ page }) => {
  await open(page, '#/place/meren');
  await page.locator('#entry').getByRole('link', { name: /^From Shadows/ }).click();
  await expect(page).toHaveTitle('From Shadows | Aeterno');
  await expect(page.getByRole('heading', { level: 1, name: 'From Shadows' })).toBeFocused();
  await expect(reader(page)).toContainText('Contains. Graphic violence.');
  await expect(page.locator('.bar')).not.toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/#\/stories$/);
  await expect(reader(page)).toBeHidden();
  await expect(page.getByRole('navigation', { name: 'Atlas' })).toBeVisible();
  await page.goBack();
  await page.getByRole('link', { name: 'Close the story and return to the map' }).click();
  await expect(page.locator('#map')).toBeVisible();
  await expect(page).toHaveTitle('Aeterno: The World Map');
});

test('parts are reached from the cover, the contents and a direct link', async ({ page }) => {
  await open(page, '#/story/the-great-hunt');
  await expect(page.getByRole('button', { name: 'Contents' })).toBeInViewport();
  expect(await reader(page).evaluate((node) => node.scrollTop)).toBe(0);
  await page.getByRole('link', { name: 'Begin' }).click();
  await expect(page.locator('#part-1')).toBeFocused();
  await page.getByRole('button', { name: 'Contents' }).click();
  await page.getByRole('link', { name: 'Part Three' }).click();
  await expect(page.locator('#part-3')).toBeFocused();
  await expect(page.locator('#part-3')).toBeInViewport();
  await page.goto('about:blank');
  await open(page, '#/story/the-great-hunt/4');
  await expect(page.locator('#part-4')).toBeInViewport();
});

test('the place in a story is kept and offered again', async ({ page }) => {
  await open(page, '#/story/the-wall/3');
  await page.mouse.move(400, 400);
  await page.mouse.wheel(0, 900);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('aeterno.bookmarks'))).toContain('the-wall');
  await page.waitForTimeout(400);
  const { at } = await page.evaluate(() => JSON.parse(localStorage.getItem('aeterno.bookmarks'))['the-wall']);
  await page.evaluate(() => { location.hash = '#/stories'; });
  await expect(page.locator('#entry').getByRole('link', { name: /^The Wall.*% read/ })).toBeVisible();
  await page.locator('#entry').getByRole('link', { name: /^The Wall/ }).click();
  await page.getByRole('button', { name: /^Continue from \d+%/ }).click();
  await expect(page.locator('.book [data-line]').nth(at)).toBeInViewport();
});

test('every story can be taken back to its beginning, and the place that was left is still offered', async ({ page }) => {
  await open(page, '#/story/the-great-hunt/1');
  const back = page.locator('.reader-bar').getByRole('button', { name: 'Back to the beginning' });
  const top = () => reader(page).evaluate((node) => node.scrollTop);
  await page.locator('#part-3').evaluate((node) => node.scrollIntoView());
  await expect.poll(() => page.evaluate(() => localStorage.getItem('aeterno.bookmarks'))).toContain('the-great-hunt');
  await reader(page).evaluate((node) => { node.scrollTop += 900; });
  await page.waitForTimeout(400);
  await reader(page).evaluate((node) => { node.scrollTop -= 60; }); // the bar comes back
  await back.click();
  expect(await top()).toBe(0);
  await expect(page.locator('#story-title')).toBeFocused();
  await expect(back).toBeHidden(); // it is no use here
  await page.getByRole('button', { name: /^Continue from \d+%/ }).click();
  expect(await top()).toBeGreaterThan(5000);
  await page.getByRole('button', { name: 'Contents' }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'The cover' }).click();
  expect(await top()).toBe(0);
  await page.getByRole('link', { name: 'Start again' }).click(); // though the address is already that of the first part
  await expect(page.locator('#part-1')).toBeFocused();
  await expect(page.locator('#part-1')).toBeInViewport();
  await page.locator('.onward').getByRole('button', { name: /^Back to the beginning/ }).click();
  expect(await top()).toBe(0);
});

test('damaged or blocked storage does no harm', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('aeterno.bookmarks', '{"the-wall":{"at":"<img>","share":9}}'); localStorage.setItem('aeterno.reading', '{"page":"x\\" onload","size":99,"face":7}'); });
  await open(page, '#/story/the-wall');
  await expect(page.getByRole('link', { name: 'Begin' })).toBeVisible();
  await expect(reader(page)).toHaveAttribute('data-page', 'parchment');
  await page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); });
  await page.reload();
  await expect(page.getByRole('link', { name: 'Begin' })).toBeVisible();
});

test('reading settings change the page and are kept', async ({ page }) => {
  await open(page, '#/story/lucky-and-blues/2');
  await page.getByRole('button', { name: 'Reading settings' }).click();
  await page.getByRole('radio', { name: 'Night' }).check();
  await page.getByRole('radio', { name: 'Plain' }).check();
  await page.getByRole('checkbox', { name: /^Movement/ }).uncheck();
  await page.getByRole('button', { name: 'Larger text' }).click();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/lucky-and-blues/); // Escape closed only the menu
  await page.reload();
  await expect(reader(page)).toHaveAttribute('data-page', 'night');
  await expect(reader(page)).toHaveAttribute('data-face', 'plain');
  await expect(reader(page)).toHaveAttribute('data-motion', 'off');
  await expect(page.locator('.art').first()).toHaveCSS('mask-image', 'none');
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0].html.slice(0, 160)}`)).toEqual([]);
});

test('drawings open larger, sketches hide behind words, and the coin flips', async ({ page }) => {
  await open(page, '#/story/a-heart-that-loved-her/1');
  const word = page.getByRole('button', { name: 'one claw', exact: true });
  await expect(word).toHaveAttribute('aria-expanded', 'false');
  await word.click();
  await expect(page.getByRole('button', { name: /^Look closer: A white-furred hand/ })).toBeVisible();
  await page.getByRole('button', { name: /^Look closer: A white-furred hand/ }).click();
  await expect(page.getByRole('dialog', { name: 'Drawing' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page).toHaveURL(/a-heart-that-loved-her/);
  await word.click();
  await expect(page.getByRole('button', { name: /^Look closer: A white-furred hand/ })).toBeHidden();
  await page.evaluate(() => { location.hash = '#/story/lucky-and-blues/2'; });
  await page.getByRole('button', { name: 'Flip the coin' }).click();
  await expect(page.locator('.coin-table [role=status]')).toHaveText(/^It lands on (a woman in profile|an hourglass)\.$/);
});

test('every picture loads, once, and has words for those who cannot see it', async ({ page }) => {
  test.setTimeout(240_000);
  await open(page);
  for (const { id, title, drawings = 0 } of read('stories')) {
    await page.evaluate((to) => { location.hash = to; }, `#/story/${id}`);
    await expect(page.locator('#story-title')).toHaveText(title); // and not the story before it
    await expect(page.locator('#reader .afterword')).toBeAttached();
    await expect(page).toHaveURL(new RegExp(`${id}$`));
    const pictures = await page.locator('#reader img[src*="assets/stories"]').evaluateAll((all) => Promise.all(all.map(async (image) => {
      const copy = new Image();
      copy.src = image.src;
      await copy.decode();
      return { src: image.getAttribute('src'), alt: image.alt, hidden: Boolean(image.closest('.coin')), right: copy.naturalWidth === image.width || copy.naturalWidth === Number(image.getAttribute('width')) };
    })));
    expect(new Set(pictures.map(({ src }) => src)).size, id).toBe(pictures.length);
    expect(pictures.filter(({ alt, hidden, right }) => (!alt && !hidden) || !right), id).toEqual([]);
    expect(pictures.filter(({ hidden }) => !hidden).length, id).toBe(drawings);
  }
});

test('a painting fills the window and holds still while its lines pass over it', async ({ page }) => {
  await open(page, '#/story/the-dark-lord-of-destruction');
  const scene = page.locator('.panorama').last();
  const place = (share) => scene.evaluate((node, part) => {
    const root = document.querySelector('#reader');
    root.scrollTop += node.getBoundingClientRect().top + part * (node.offsetHeight - root.clientHeight);
    const box = node.querySelector('.panorama-view').getBoundingClientRect();
    const image = node.querySelector('img').getBoundingClientRect();
    return { top: Math.round(box.top), full: Math.abs(box.height - root.clientHeight) < 2, covers: image.height >= box.height - 58 /* the bar */ && image.width >= box.width - 2 };
  }, share);
  for (const share of [0.1, 0.5, 0.9]) expect(await place(share)).toEqual({ top: 0, full: true, covers: true });
  await expect(scene.locator('p')).toHaveCount(3);
  await scene.getByRole('button', { name: /^Look closer: Rupert runs/ }).click();
  await expect(page.getByRole('dialog', { name: 'Drawing' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(reader(page)).toHaveAttribute('data-motion', 'off');
  const apart = await scene.evaluate((node) => node.querySelector('p').getBoundingClientRect().top - node.querySelector('img').getBoundingClientRect().bottom);
  expect(apart).toBeGreaterThanOrEqual(0); // the words sit under the picture, and cover none of it
});

test('no story is wider than the window', async ({ page }) => {
  await open(page);
  for (const { id, title } of read('stories')) {
    await page.evaluate((to) => { location.hash = to; }, `#/story/${id}`);
    await expect(page).toHaveURL(new RegExp(`${id}$`));
    await expect(page.locator('#story-title')).toHaveText(title); // and not the story before it
    await expect(page.locator('#reader .afterword')).toBeAttached();
    expect(await reader(page).evaluate((node) => node.scrollWidth - node.clientWidth), id).toBe(0);
  }
});

test('a story that cannot be fetched says so', async ({ page }) => {
  await open(page, '#/stories');
  await page.route('**/data/stories/open-eyes.json', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: 'not json' }));
  await page.evaluate(() => { console.error = () => {}; location.hash = '#/story/open-eyes'; });
  await expect(page.getByRole('alert').filter({ hasText: 'could not be opened' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to the stories' }).click();
  await expect(page.locator('#entry')).toContainText('The Stories');
});

test('going quickly from story to story ends on the last one', async ({ page }) => {
  await open(page, '#/stories');
  await page.evaluate(() => { for (const id of ['the-wall', 'open-eyes', 'ballad']) location.hash = `#/story/${id}`; });
  await expect(page.getByRole('heading', { level: 1, name: 'The Ballad of the Solaris and Celestia' })).toBeVisible();
  await expect(reader(page).locator('.cover')).toHaveCount(1);
  await page.evaluate(() => { location.hash = '#/story/the-wall'; location.hash = '#/'; });
  await page.waitForTimeout(500);
  await expect(reader(page)).toBeHidden();
});

test('the camera, the weather and what happens once all follow the story, and stop when movement is off', async ({ page }) => {
  await open(page, '#/story/from-shadows');
  const veil = page.locator('.veil');
  await page.evaluate(() => { // note what the veil shows, as it can be over before it is looked for
    window.seen = [];
    new MutationObserver(([{ target }]) => { if (target.dataset.kind) window.seen.push(target.dataset.kind); }).observe(document.querySelector('.veil'), { attributes: true });
  });
  const line = page.locator('[data-effect="invert"]').first();
  const visit = () => line.evaluate((node) => { node.scrollIntoView({ block: 'center' }); });
  await visit();
  await expect.poll(() => page.evaluate(() => window.seen)).toEqual(['invert']);
  await expect(veil).toBeHidden(); // and it is over by itself
  await reader(page).evaluate((node) => { node.scrollTop = 0; });
  await page.waitForTimeout(200);
  await visit();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.seen)).toEqual(['invert']); // only ever once
  await page.locator('[data-weather="still"] p').first().evaluate((node) => node.scrollIntoView({ block: 'center' }));
  await expect(page.locator('.air')).toHaveClass(/is-falling/);
  const zoom = (share) => page.locator('.panorama[data-camera="in"]').evaluate(async (node, part) => {
    const root = document.querySelector('#reader');
    root.scrollTop += node.getBoundingClientRect().top + part * (node.offsetHeight - root.clientHeight);
    await new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); });
    return node.querySelector('img').getBoundingClientRect().height / root.clientHeight;
  }, share);
  expect((await zoom(0.95)) / (await zoom(0.05))).toBeGreaterThan(1.6);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('about:blank');
  await open(page, '#/story/from-shadows');
  await visit();
  await page.waitForTimeout(400);
  await expect(veil).toBeHidden();
  await expect(page.locator('.air')).toBeHidden();
  expect(Math.abs((await zoom(0.95)) - (await zoom(0.05)))).toBeLessThan(0.01);
});

test('eleven pebbles are left beside The Wall, and none of them is read aloud', async ({ page }) => {
  await open(page, '#/story/the-wall');
  await expect(page.locator('.column p > .pebble[aria-hidden="true"]')).toHaveCount(11);
  await expect(page.locator('.found .pebbles[aria-hidden="true"] .pebble')).toHaveCount(11);
});

test('dark never falls across a light page with a hard edge', async ({ page }) => {
  await open(page, '#/story/the-weight-of-duty');
  const lantern = page.locator('.lantern');
  const go = (block) => page.locator('.scene[data-mood="blind"]').evaluate((node, where) => { document.querySelector('#reader').scrollTop += node.getBoundingClientRect().top + (where === 'edge' ? -innerHeight / 2 : innerHeight); }, block);
  await go('edge');
  await page.waitForTimeout(900);
  await expect(lantern).toHaveCSS('opacity', '0'); // half of the window is still light
  await go('inside');
  await expect(lantern).toHaveCSS('opacity', '1');
  // Every painting reaches past its own edges, above and below, so that the page can run into it.
  const reach = await page.locator('.panorama').evaluateAll((all) => all.map((node) => [getComputedStyle(node, '::before').top, getComputedStyle(node, '::after').bottom].map(parseFloat)));
  expect(reach.flat().every((far) => far < -100)).toBe(true);
});

test('Taelos comes to Soli in the void, and fades out of it', async ({ page }) => {
  await open(page, '#/story/the-wall');
  const [comes, goes] = [page.locator('.panorama[data-light="sun"]').first(), page.locator('.panorama[data-camera="away"]')];
  await expect(comes.locator('p')).toHaveCount(3);
  await expect(comes).toContainText('Men call me Taelos');
  const shown = (share) => goes.evaluate(async (node, part) => {
    document.querySelector('#reader').scrollTop += node.getBoundingClientRect().top + part * (node.offsetHeight - innerHeight);
    await new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); });
    return Number(getComputedStyle(node.querySelector('img')).opacity);
  }, share);
  expect(await shown(0.1)).toBeGreaterThan(0.95);
  expect(await shown(0.98)).toBeLessThan(0.1);
});

test('a drawing beside the text never squeezes it into a ribbon', async ({ page, isMobile }) => {
  test.skip(isMobile, 'drawings stand above the text on a phone');
  await open(page);
  for (const { id, title } of read('stories')) {
    await page.evaluate((to) => { location.hash = to; }, `#/story/${id}`);
    await expect(page.locator('#story-title')).toHaveText(title);
    const wide = await page.locator('.book .art:is(.is-left, .is-right)').evaluateAll((all) => all.map((node) => node.offsetWidth / node.closest('.column').offsetWidth));
    expect(wide.every((share) => share < 0.55), id).toBe(true);
  }
});

test('the tavern lamp burns lower as the night goes on, and is out when the hood comes down', async ({ page }) => {
  await open(page, '#/story/silverroots-and-starlight');
  await expect(page.locator('.play-switch')).toHaveCount(2);
  await expect(page.locator('.glint[aria-hidden="true"]')).toHaveCount(5);
  const burn = async (locator) => { // how bright the lamp is meant to be with this on the screen
    await locator.evaluate((node) => node.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(250);
    return page.evaluate(() => { const root = document.querySelector('#reader'); return root.classList.contains('is-lamplit') ? Number(root.style.getPropertyValue('--burn')) : 0; });
  };
  const lines = page.locator('.column > p');
  const early = await burn(lines.filter({ hasText: 'They wheezed into their mugs' }));
  const late = await burn(lines.filter({ hasText: 'They toasted sloppily' }));
  expect(early).toBeGreaterThan(late);
  expect(late).toBeGreaterThan(0);
  const last = page.locator('.panorama').last(); // the stranger's eye, with the table in it
  await expect(last).toContainText('But only just.');
  expect(await burn(last)).toBe(0);
});

test('a film moves a camera through the painting and holds each caption while it is read', async ({ page }) => {
  test.slow();
  await letFilmsRun(page);
  await open(page, '#/story/silverroots-and-starlight/film-18');
  const film = page.locator('.panorama.is-film').last();
  await expect.poll(() => film.evaluate((node) => Math.abs(node.getBoundingClientRect().top)), { timeout: 20000 }).toBeLessThan(3); // the address leads straight to it
  const to = (which, from) => film.locator('.cue').nth(which).evaluate((cue, at) => { const root = document.querySelector('#reader'); root.scrollBy({ top: cue.getBoundingClientRect().top - root.clientHeight * at, behavior: 'instant' }); }, from);
  await to(0, 0.45);
  await expect(film.locator('canvas.film')).toHaveCount(1);
  await expect(film).toHaveClass(/is-filmed/);
  await expect(film.getByRole('img')).toHaveAttribute('alt', /five friends/); // the painting is still there for those who cannot see it
  const [smiled, only] = [film.locator('.caption').nth(0), film.locator('.caption').nth(1)];
  await expect(smiled).toHaveCSS('opacity', '1');
  await expect(only).toHaveCSS('opacity', '0');
  const before = await smiled.boundingBox();
  await to(0, 0.38);
  const after = await smiled.boundingBox();
  expect(Math.abs(after.y - before.y)).toBeLessThan(2); // it holds still
  await to(1, 0.45);
  await expect(only).toHaveCSS('opacity', '1');
  await expect(smiled).toHaveCSS('opacity', '0');
  // With movement off it is a picture again, with all of its words beneath it.
  await page.evaluate(() => document.querySelector('#reader').scrollBy(0, -40)); // brings back the bar
  await page.getByRole('button', { name: 'Reading settings' }).click();
  await page.getByRole('checkbox', { name: /Movement/ }).uncheck();
  await expect(film.locator('canvas.film')).toHaveCount(0);
  await expect(smiled).toHaveCSS('opacity', '1');
  await expect(only).toHaveCSS('opacity', '1');
});

test('a painting is still shown, with its words, where it cannot be filmed', async ({ page }) => {
  await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function context(kind, ...rest) { return kind.startsWith('webgl') ? null : get.call(this, kind, ...rest); }; });
  await open(page, '#/story/silverroots-and-starlight');
  const film = page.locator('.panorama.is-film').last();
  await film.evaluate((node) => { const root = document.querySelector('#reader'); const box = node.getBoundingClientRect(); root.scrollBy({ top: box.top + (box.height - root.clientHeight) * 0.35, behavior: 'instant' }); });
  await page.waitForTimeout(800);
  await expect(film).not.toHaveClass(/is-filmed/);
  await expect(film.getByRole('img')).toHaveCSS('opacity', '1');
  await expect(film.locator('.caption').first()).toHaveCSS('opacity', '1');
});

test('a painting is held whole and still before the page moves on, clear of the bar', async ({ page }) => {
  test.slow();
  await open(page);
  const held = await page.evaluate(async () => {
    const { reel, STILL } = await import('/js/reader/film.js');
    const at = ({ state, line }, share) => { line.progress(share); const { _gsap, ...shot } = state; return JSON.stringify(shot, null, _gsap && 0); };
    const last = reel([{ zoom: 2 }, { zoom: 2.2 }, { zoom: 0 }], [[0.1, 0.4]], { rests: 0.6, parts: 0.9, leaves: { ambient: 0 } });
    const first = reel([{ zoom: 0 }, { zoom: 2 }, { zoom: 2.4 }], [[0.5, 0.8]], { opens: 0.4 });
    return { still: at(last, 0.62) === at(last, 0.88), whole: JSON.parse(at(last, 0.7)).zoom, dark: JSON.parse(at(last, 1)).ambient, opens: at(first, 0) === at(first, 0.39), light: STILL.ambient };
  });
  expect(held).toEqual({ still: true, whole: 0, dark: 0, opens: true, light: 1 });
  // Every painting has the room for it: most of a window after its last words, or before its first ones.
  await letFilmsRun(page);
  for (const story of ['ballad', 'the-wall']) {
    await page.goto(`/#/story/${story}`);
    await page.locator(`#reader .book`).waitFor();
    const rooms = await page.locator('.panorama.is-film').evaluateAll((all) => all.map((node) => {
      const box = node.getBoundingClientRect();
      const cues = [...node.querySelectorAll('.cue')].map((cue) => cue.getBoundingClientRect());
      const high = document.querySelector('#reader').clientHeight;
      if (!cues.length) return (box.height - high) / high;
      return node.matches('.is-whole-first') ? (cues[0].top - box.top) / high : (box.bottom - cues.at(-1).bottom - high) / high;
    }));
    for (const room of rooms) expect(room).toBeGreaterThan(0.95);
  }
});

test('a long line is read a phrase at a time, with every word kept and never two captions at once', async ({ page }) => {
  test.slow();
  await letFilmsRun(page);
  await open(page, '#/story/silverroots-and-starlight/film-10');
  const text = await (await page.request.get('/data/stories/silverroots-and-starlight.json')).json();
  const lines = text.parts.flatMap(({ scenes }) => scenes.flatMap(({ blocks }) => blocks.flatMap(({ stage, lines: each }) => (stage ? each : []))));
  const shown = await page.locator('.is-film .panorama-lines p').evaluateAll((all) => all.map((line) => line.textContent.trim()));
  expect(shown).toEqual(lines.map((line) => line.replace(/\*/g, '')));
  const film = page.locator('.panorama.is-film').nth(9);
  await expect(film).toHaveClass(/is-filmed/);
  const cues = film.locator('.cue');
  await expect(cues).toHaveCount(6);
  for (const at of [0, 3, 5]) {
    await cues.nth(at).evaluate((cue) => { const root = document.querySelector('#reader'); const box = cue.getBoundingClientRect(); root.scrollBy({ top: box.top - root.clientHeight * 0.45, behavior: 'instant' }); });
    await expect(film.locator('.caption.is-up')).toHaveCount(1);
    await expect(cues.nth(at).locator('.caption')).toHaveCSS('opacity', '1');
  }
});

test('the books on the shelf stand apart, each with its cover and its words in full', async ({ page }) => {
  await page.goto('/#/stories');
  const books = page.locator('.bookshelf > li');
  await expect(books).not.toHaveCount(0);
  const boxes = await books.evaluateAll((all) => all.map((li) => {
    const book = li.querySelector('a').getBoundingClientRect();
    const cover = li.querySelector('.volume-face').getBoundingClientRect();
    const words = li.querySelector('small').getBoundingClientRect();
    return { left: book.left, right: book.right, top: book.top, bottom: book.bottom, wide: li.clientWidth, cover: cover.width, words: words.bottom };
  }));
  for (const box of boxes) {
    expect(box.cover).toBeGreaterThan(box.wide * 0.95);
    expect(box.words).toBeLessThanOrEqual(box.bottom + 1);
  }
  const clash = boxes.some((a, i) => boxes.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
  expect(clash).toBe(false);
});
