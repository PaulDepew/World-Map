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

test('the quizzes are offered on the encyclopedia, their categories, their entries and in search', async ({ page }) => {
  const sites = ['Aether-Affinity', 'Suggested-Culture-Aeterno', 'Faiths-of-Aeterno'].map((name) => `https://pauldepew.github.io/${name}/`);
  const quizzes = page.locator('#entry .quiz');
  const hrefs = () => quizzes.evaluateAll((all) => all.map(({ href }) => href));
  await open(page, '#/encyclopedia');
  await page.getByRole('button', { name: 'Quizzes' }).click();
  await expect(page.locator('#quizzes')).toBeFocused();
  await expect(quizzes.first()).toBeInViewport();
  expect(await hrefs()).toEqual(sites);
  for (const [route, at] of [['encyclopedia/aether', 0], ['encyclopedia/peoples', 1], ['encyclopedia/faiths', 2], ['lore/hydor', 0], ['lore/velkin', 1], ['lore/dragon-sages', 2]]) {
    await page.evaluate((to) => { location.hash = to; }, `#/${route}`);
    await expect(quizzes).toHaveCount(1);
    expect(await hrefs(), route).toEqual([sites[at]]);
  }
  await open(page, '#/encyclopedia/orders');
  await expect(quizzes).toHaveCount(0);
});

test('a quiz opens from its card and from search, and Back returns to the atlas', async ({ browser }) => {
  const page = await browser.newPage();
  await page.route('https://pauldepew.github.io/**', (route) => route.fulfill({ contentType: 'text/html', body: '<title>Quiz</title>' }));
  await open(page, '#/lore/velkin');
  await page.getByRole('link', { name: /Take the culture quiz$/ }).click();
  await expect(page).toHaveURL('https://pauldepew.github.io/Suggested-Culture-Aeterno/');
  await page.goBack();
  await expect(page).toHaveTitle('Velkin | Aeterno');
  await page.getByRole('combobox').fill('quiz');
  await expect(page.getByRole('option')).toHaveCount(3);
  await page.getByRole('option', { name: /^Faith quiz/ }).click();
  await expect(page).toHaveURL('https://pauldepew.github.io/Faiths-of-Aeterno/');
  await page.close();
});

test('the Church shows its Family as portraits, each leading to its page and opening larger', async ({ page }) => {
  await open(page, '#/lore/church-reverent-mother');
  const family = entry(page).locator('.family .item');
  await expect(family).toHaveCount(10);
  await family.filter({ hasText: 'The Librarian' }).click();
  await expect(page).toHaveTitle('The Librarian | Aeterno');
  await expect(entry(page).locator('.figure figcaption')).toBeVisible();
  await entry(page).getByRole('button', { name: /^Look closer: A hooded woman/ }).click();
  const viewer = page.getByRole('dialog', { name: 'Picture' });
  await expect(viewer.getByRole('img')).toBeVisible();
  const box = await viewer.boundingBox();
  const { width, height } = page.viewportSize();
  expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height).toBe(true);
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await expect(page).toHaveTitle('The Librarian | Aeterno'); // Escape closed the picture, and not the page
  await expect(entry(page).locator('.mentions')).toContainText('The Church of the Reverent Mother');
  await open(page, '#/encyclopedia/faiths');
  const house = entry(page).locator('.is-gallery').filter({ has: page.getByRole('heading', { name: 'The Reverent Family' }) });
  await expect(house.locator('.is-portrait')).toHaveCount(11);
});

test('every picture in the encyclopedia loads and has words for those who cannot see it', async ({ page }) => {
  await open(page);
  const broken = await page.evaluate(async () => {
    const entries = await (await fetch('data/lore.json')).json();
    const files = entries.flatMap((item) => [item.image, item.depth, item.thumb, item.card, item.photo?.image, ...(item.read ?? []).map(({ image }) => image)].filter(Boolean).map((file) => [file, item.id]));
    const out = [];
    await Promise.all(files.map(async ([file, id]) => { const image = new Image(); image.src = `assets/lore/${file}`; try { await image.decode(); } catch { out.push(`${id}: ${file}`); } }));
    return [...out, ...entries.filter(({ image, alt }) => image && !alt).map(({ id }) => `${id}: no words`)];
  });
  expect(broken).toEqual([]);
});

test('every element has a picture, its story and its opposite, and the story leads back', async ({ page }) => {
  await open(page, '#/encyclopedia/aether');
  await expect(entry(page).locator('.is-gallery .is-portrait')).toHaveCount(14);
  await open(page, '#/lore/pir');
  await expect(entry(page).getByRole('button', { name: /^Look closer: A man with hair like fire/ })).toBeVisible();
  await expect(entry(page).locator('.links').getByRole('link', { name: /^Kryos/ })).toBeVisible();
  await expect(entry(page).locator('figcaption').getByRole('link', { name: 'The Ballad of the Solaris and Celestia' })).toHaveAttribute('href', '#/story/ballad/2');
  const wall = entry(page).locator('.is-tale').filter({ hasText: 'The Wall' });
  await expect(wall).toHaveAttribute('href', '#/story/the-wall');
  await wall.click();
  await expect(page.locator('#story-title')).toHaveText('The Wall');
  await expect(page.locator('.afterword .mentions').getByRole('link', { name: 'Pir', exact: true })).toHaveAttribute('href', '#/lore/pir');
});

test('a people of many peoples shows each of them', async ({ page }) => {
  await open(page, '#/lore/humans');
  await expect(entry(page).locator('.family .is-portrait')).toHaveCount(9);
  await entry(page).locator('.family .is-portrait').filter({ hasText: 'Sunwalkers' }).click();
  await expect(page).toHaveTitle('Sunwalkers | Aeterno');
  await expect(entry(page).locator('.is-tale')).toHaveCount(2);
});

test('a picture gains depth where movement is welcome, stays a picture where it is not, and tidies up behind itself', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 700 });
  await open(page, '#/lore/rhemius');
  await expect(entry(page).locator('.figure .film.is-drawn')).toHaveCount(1);
  await expect(entry(page).getByRole('button', { name: /^Look closer/ })).toBeEnabled();
  await open(page, '#/lore/thalara');
  await expect(page.locator('.film')).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '#/lore/aeryn');
  await expect(entry(page).locator('.figure img')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.locator('.film')).toHaveCount(0);
});
