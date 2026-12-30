import AxeBuilder from '@axe-core/playwright';
import { test, expect, open } from './helpers.mjs';

for (const route of ['', '#/index', '#/houses', '#/kingdom', '#/chronicle', '#/about', '#/region/grassbelly', '#/encyclopedia', '#/encyclopedia/faiths', '#/lore/aether', '#/lore/sealed-folios', '#/lore/lady-of-luck', '#/lore/pridelands-abantu', '#/lore/reverent-mother', '#/place/caervaryn/lore/anointing', '#/place/palace-of-dawn/lore/rank-and-silk', '#/stories', '#/story/the-weight-of-duty', '#/story/ballad', '#/story/ballad/2', '#/story/open-eyes/4', '#/story/the-dark-lord-of-destruction/2', '#/story/lucky-and-blues/3', '#/story/the-great-hunt/3', '#/place/dimans', '#/place/caervaryn/tale/war-of-petals']) {
  test(`meets WCAG 2.2 AA: ${route || 'home'}`, async ({ page }) => {
    await open(page, route);
    await page.waitForTimeout(400);
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes.slice(0, 3).map(({ html, failureSummary }) => html.slice(0, 140) + failureSummary.slice(0, 200)).join(' | ')}`)).toEqual([]);
  });
}
