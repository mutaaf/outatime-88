// Launcher shortcuts (ticket 0320): long-pressing the installed icon offers DAILY, ENDLESS and
// THIS WEEK. Each one must open its screen even on a plane: the service worker answers a
// navigation with a query string from the cached page (ignoreSearch), and the deep link
// (ticket 0110) does the rest. Kept out of offline.spec.js so it stays cheap to repeat.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { APP, watchPage } from './helpers.js';

test.use({ serviceWorkers: 'allow' });

const shortcuts = () => JSON.parse(readFileSync('dist/outatime/manifest.webmanifest', 'utf8')).shortcuts;

test('every manifest shortcut opens its screen with no network', async ({ page, context }) => {
  test.setTimeout(90_000);
  const problems = watchPage(page);
  const list = shortcuts();
  expect(list.map((s) => s.url)).toEqual([`${APP}?play=daily`, `${APP}?play=infinite`, `${APP}?board=week`]);

  await page.goto(`${APP}?debug`);
  await expect(page.locator('#offlinePill')).toHaveText(/READY FOR OFFLINE/, { timeout: 40_000 });
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 10_000 }).toBe(true);
  await context.setOffline(true);

  const cleaned = () => expect.poll(() => page.evaluate(() => location.search)).toBe('');
  await page.goto(list[0].url);
  await expect(page.locator('#playHint')).toHaveText("TAP TO RACE TODAY'S DAILY");
  await cleaned();

  await page.goto(list[1].url);
  await expect(page.locator('#playHint')).toHaveText('TAP TO DRIVE THE ENDLESS HIGHWAY');
  await cleaned();

  await page.goto(list[2].url);
  await expect(page.locator('#leaderboardModal')).toBeVisible();
  await expect(page.locator('.board-tab[data-board="week"]')).toHaveAttribute('aria-selected', 'true');
  await cleaned();

  await context.setOffline(false);
  const benign = /Failed to load resource|ERR_INTERNET_DISCONNECTED|NetworkError|api\//i;
  expect(problems.filter((p) => !benign.test(p))).toEqual([]);
});
