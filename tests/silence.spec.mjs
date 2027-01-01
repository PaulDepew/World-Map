import { test, expect } from '@playwright/test';

test('if the recordings cannot be had, the story still plays', async ({ page }) => { // without the shared checks, since the missing files are the point
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/assets/voice/**', (route) => route.abort());
  await page.goto('/#/story/the-dark-lord-of-destruction');
  await page.locator('.cover').getByRole('button', { name: 'Listen' }).click();
  await expect(page.locator('.book [data-line].is-now').first()).toBeVisible({ timeout: 25_000 });
});
