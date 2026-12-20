// A second Escape while the pause sheet's chunk is still downloading resumes the race. Escape
// pauses at once but the sheet (the garage modal) shows only once its chunk is in; on a slow
// connection (or a loaded CI runner) the second press used to ask for the sheet again, so the race
// sat PAUSED behind a sheet that then came up anyway. The second press now takes the pause back.
import { test, expect } from '@playwright/test';
import { APP, watchPage, racing } from './helpers.js';

const GARAGE_CHUNK = /\/assets\/garage-ui-[\w-]+\.js$/;
const status = (page) => page.evaluate(() => window.__OT.GameState.status);

test('Escape twice while the pause sheet is still loading drives on, and no sheet pops up later', async ({ page }) => {
  const problems = watchPage(page);
  let release;
  const held = new Promise((r) => { release = r; });
  await page.route(GARAGE_CHUNK, async (route) => { await held; await route.continue(); });
  await page.goto(`${APP}?debug`);
  await page.evaluate(() => window.__OT.ready());
  await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
  await racing(page);

  await page.keyboard.press('Escape');
  expect(await status(page)).toBe('PAUSED');
  await expect(page.locator('#garageModal')).toBeHidden(); // its chunk is held
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__OT.GameState.status === 'PLAYING', null, { timeout: 5000 });

  const loaded = page.waitForResponse(GARAGE_CHUNK);
  release();
  await loaded;
  const t = await page.evaluate(() => window.__OT.GameState.raceTime);
  await page.waitForFunction((t0) => window.__OT.GameState.raceTime > t0 + 0.5, t);
  expect(await status(page)).toBe('PLAYING');
  await expect(page.locator('#garageModal')).toBeHidden();

  // The sheet still opens on the next Escape, and closes back into the race.
  await page.keyboard.press('Escape');
  await expect(page.locator('#garageModal')).toBeVisible();
  expect(await status(page)).toBe('PAUSED');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__OT.GameState.status === 'PLAYING');
  await expect(page.locator('#garageModal')).toBeHidden();
  expect(problems).toEqual([]);
});

test('a pause press still pauses after the race drove on while the sheet was loading (pad START)', async ({ page }) => {
  const problems = watchPage(page);
  let release;
  const held = new Promise((r) => { release = r; });
  await page.route(GARAGE_CHUNK, async (route) => { await held; await route.continue(); });
  await page.goto(`${APP}?debug`);
  await page.evaluate(() => window.__OT.ready());
  await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
  await racing(page);

  await page.keyboard.press('Escape');
  expect(await status(page)).toBe('PAUSED');
  // What pad START / the TV resume do with no sheet up: drive on directly.
  await page.evaluate(() => { window.__OT.GameState.status = 'PLAYING'; });
  await page.keyboard.press('Escape');
  expect(await status(page)).toBe('PAUSED');
  release();
  await expect(page.locator('#garageModal')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__OT.GameState.status === 'PLAYING');
  expect(problems).toEqual([]);
});
