import { test as base, expect } from '@playwright/test';

/** Every test fails if the page logs an error, breaks its security policy or asks another site for anything. */
export const test = base.extend({
  page: async ({ page }, use) => {
    const faults = [];
    page.on('console', (message) => { if (message.type() === 'error') faults.push(message.text()); });
    page.on('pageerror', (error) => faults.push(String(error)));
    page.on('response', (response) => { if (response.status() >= 400) faults.push(`${response.status()} ${response.url()}`); });
    page.on('request', (request) => { if (!/^(http:\/\/localhost:4173|data:|blob:)/.test(request.url())) faults.push(`outside request: ${request.url()}`); });
    await use(page);
    expect(faults).toEqual([]);
  },
});

export async function open(page, route = '') {
  await page.goto(`/${route}`);
  await page.waitForSelector('html[data-ready]');
  await settle(page);
}

/** Wait until the map has stopped moving. */
export async function settle(page) {
  await page.evaluate(() => { window.lastKey = null; });
  await page.waitForTimeout(80);
  await page.waitForFunction(() => {
    const now = document.querySelector('.leaflet-marker-icon').getBoundingClientRect();
    const key = `${now.x},${now.y},${document.querySelector('#scale-bar').style.width}`;
    const still = window.lastKey === key;
    window.lastKey = key;
    return still;
  }, null, { polling: 150 });
}
export { expect };

/** Test machines have no graphics card, and the site draws no films without one. This lets it, in a small window. */
export async function letFilmsRun(page, width = 420, height = 380) {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function context(kind, wants, ...rest) { return get.call(this, kind, wants && { ...wants, failIfMajorPerformanceCaveat: false }, ...rest); };
  });
  await page.addInitScript(() => { const ask = WebGL2RenderingContext.prototype.getParameter; WebGL2RenderingContext.prototype.getParameter = function parameter(what) { return what === 37446 ? 'A graphics card' : ask.call(this, what); }; });
  await page.setViewportSize({ width, height });
}
