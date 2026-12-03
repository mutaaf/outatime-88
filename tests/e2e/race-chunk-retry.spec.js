import { test, expect } from '@playwright/test';
import { APP, watchPage, racing } from './helpers.js';

// Ticket 0325: a race start whose chunks failed to download does not stick. The next tap on
// PLAY loads them again and starts the race, without a reload; the failed tap says so with
// index.html's one-line RELOAD note (#bootNote, also used by 0312 and 0313).

const RACE_STEP = '**/outatime/assets/race-step-*.js';
const PLAY = '#btnStartRace';
const NOTE = '#bootNote';

async function bootedTitle(page) {
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__otBooted && window.__OT && window.__OT.GameState.status === 'TITLE');
  await expect(page.locator(PLAY)).toBeVisible();
}

test('the race chunk fails to load, then PLAY works again once the network is back', async ({ page }) => {
  const problems = watchPage(page);
  let broken = true, asked = 0;
  await page.route(RACE_STEP, (r) => { asked++; return broken ? r.abort() : r.continue(); });
  // src/offline.js reloads once on a failed chunk (a stale deploy), at most once per 10 s. Here
  // that reload is already spent (or offline.js never loaded): the failure reaches the start.
  await page.addInitScript(() => window.addEventListener('vite:preloadError', (e) => e.stopImmediatePropagation()));
  await bootedTitle(page);
  await expect.poll(() => asked).toBeGreaterThan(0); // the boot prefetch asked (and failed)
  let loads = 0;
  page.on('load', () => { loads++; });

  // The boot prefetch already failed; this tap tries again and fails too.
  const before = asked;
  await page.locator(PLAY).click();
  await expect(page.locator(NOTE)).toBeVisible();
  await expect(page.locator(NOTE)).toContainText('tap PLAY again');
  await expect.poll(() => asked).toBeGreaterThan(before);
  expect(await page.evaluate(() => window.__OT.GameState.status)).toBe('TITLE');
  await expect(page.locator(PLAY)).toBeVisible();

  // Network back: the same button starts the race, no reload.
  broken = false;
  await page.locator(PLAY).click();
  await racing(page);
  await expect(page.locator(NOTE)).toBeHidden();
  expect(loads).toBe(0); // no reload: the same page started the race
  // Endless hazards (hazard-run imports the race step, so its boot load failed too) are in.
  await page.waitForFunction(() => Boolean(window.__OT.hazard('BRIDGE')));
  // Only the aborted chunk requests may have logged; nothing else went wrong.
  expect(problems.filter((p) => !/race-step|Failed to fetch dynamically imported module|net::ERR_FAILED/.test(p))).toEqual([]);
});

test('two quick taps during a slow load start exactly one race', async ({ page }) => {
  const problems = watchPage(page);
  let release;
  const gate = new Promise((res) => { release = res; });
  await page.route(RACE_STEP, async (r) => { await gate; return r.continue(); });
  await page.goto(`${APP}?debug`);
  await expect(page.locator(PLAY)).toBeVisible();
  // Both starts wait on one load: the same pending start comes back for the second tap.
  expect(await page.evaluate(() => { const a = window.__OT.startRace(); const b = window.__OT.startRace(); window.__p = a; return a === b && a instanceof Promise; })).toBe(true);
  release();
  await racing(page);
  await page.evaluate(() => window.__p);
  await expect(page.locator(NOTE)).toBeHidden();
  expect(problems).toEqual([]);
});

test('going home while the race chunk loads still cancels the queued start (0185)', async ({ page }) => {
  const problems = watchPage(page);
  let release;
  const gate = new Promise((res) => { release = res; });
  await page.route(RACE_STEP, async (r) => { await gate; return r.continue(); });
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT && window.__OT.home());
  await page.evaluate(() => { window.__p = window.__OT.startRace(); });
  // QUIT TO HOME (src/home.js) is the path every home button takes: showTitle in main.
  await page.evaluate(() => document.querySelector('[data-home]').click());
  release();
  expect(await page.evaluate(() => window.__p)).toBeNull();
  expect(await page.evaluate(() => window.__OT.GameState.status)).toBe('TITLE');
  // The cancel is spent: the next tap starts a race.
  await page.locator(PLAY).click();
  await racing(page);
  expect(problems).toEqual([]);
});

test.describe('phone, touch (390x844)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('a failed start says so and the next tap on PLAY races', async ({ page }) => {
    watchPage(page);
    let broken = true;
    await page.route(RACE_STEP, (r) => (broken ? r.abort() : r.continue()));
    await page.addInitScript(() => window.addEventListener('vite:preloadError', (e) => e.stopImmediatePropagation()));
    await bootedTitle(page);
    await page.locator(PLAY).tap();
    await expect(page.locator(NOTE)).toBeVisible();
    const box = await page.locator(NOTE).boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    await page.screenshot({ path: test.info().outputPath('note-390.png') });
    broken = false;
    await page.locator(PLAY).tap();
    await racing(page);
    await expect(page.locator(NOTE)).toBeHidden();
  });
});
