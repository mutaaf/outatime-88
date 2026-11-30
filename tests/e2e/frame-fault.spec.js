import { test, expect } from '@playwright/test';
import { APP, watchPage, racing, nextFrames } from './helpers.js';

// Ticket 0313: one thrown error in a frame must not freeze the game. mainLoop schedules the next
// frame before it runs the frame; a lone bad frame is swallowed (logged once), and 30 bad frames
// in a row stop the sim and show a "Something went wrong" card with RESTART and TITLE.
// SoundEngine.updateEngine runs once every frame, so patching it (via ?debug) is the throw.

const CARD = '#frameFault';
// 30 bad frames plus a cold fetch of the card's chunk: seconds on a starved CI runner.
const SHOWN = { timeout: 20_000 };

/** Make every frame throw (n < 0) or just the next n frames. Returns nothing. */
function breakFrames(page, n) {
  return page.evaluate((n) => {
    const s = window.__OT.audio();
    if (!s.__real) s.__real = s.updateEngine;
    let left = n;
    s.updateEngine = function () {
      if (left !== 0) { left--; throw new Error('test: frame fault'); }
      return s.__real.apply(this, arguments);
    };
  }, n);
}

/** The attract road's position: it moves only while the game's frames run. */
async function frameCount(page) {
  return page.evaluate(() => window.__OT.GameState.trackPos);
}

/** Console lines from the injected throw. */
const injected = (problems) => problems.filter((p) => p.includes('test: frame fault'));
/** Only the injected error is allowed in the console. */
const realProblems = (problems) => problems.filter((p) => !p.includes('test: frame fault'));

test('one bad frame costs a frame, not the session', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT && window.__OT.GameState);
  await nextFrames(page, 3);
  await breakFrames(page, 1);
  await nextFrames(page, 3);
  const before = await frameCount(page);
  await nextFrames(page, 5);
  // The attract road still rolls: the loop survived the throw.
  expect(await frameCount(page)).toBeGreaterThan(before);
  await expect(page.locator(CARD)).toHaveCount(0);
  expect(injected(problems).length).toBe(1); // the throw did happen
  expect(realProblems(problems)).toEqual([]);
});

test('a bad frame mid-race does not stop the race', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT && window.__OT.ready && window.__OT.ready());
  await page.evaluate(() => window.__OT.startRace({ mode: 'INFINITE' }));
  await racing(page);
  await breakFrames(page, 3);
  await nextFrames(page, 6);
  const t0 = await page.evaluate(() => window.__OT.GameState.raceTime);
  await page.waitForFunction((t0) => window.__OT.GameState.raceTime > t0 + 0.1, t0);
  expect(await page.evaluate(() => window.__OT.GameState.status)).toBe('PLAYING');
  await expect(page.locator(CARD)).toHaveCount(0);
  expect(injected(problems).length).toBe(1); // three throws, one (rate-limited) line
  expect(realProblems(problems)).toEqual([]);
});

test('30 bad frames in a race: the sim stops, the card shows, TITLE goes home (keyboard)', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT && window.__OT.ready && window.__OT.ready());
  const saveBefore = await page.evaluate(() => localStorage.getItem('outatime_cruisn_88_save_v2'));
  await page.evaluate(() => window.__OT.startRace({ mode: 'INFINITE' }));
  await racing(page);
  await breakFrames(page, -1);
  const card = page.locator(CARD);
  await expect(card).toBeVisible(SHOWN);
  await expect(card).toHaveAttribute('role', 'alert');
  await expect(card).toContainText('Something went wrong.');
  expect(await page.evaluate(() => window.__OT.GameState.status)).toBe('PAUSED');
  // The sim holds while the card is up.
  const t0 = await page.evaluate(() => window.__OT.GameState.raceTime);
  await nextFrames(page, 10);
  expect(await page.evaluate(() => window.__OT.GameState.raceTime)).toBe(t0);
  expect(await page.evaluate(() => localStorage.getItem('outatime_cruisn_88_save_v2'))).toBe(saveBefore);
  for (const name of ['RESTART', 'TITLE']) {
    const box = await card.getByRole('button', { name }).boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width);
  }
  await expect(card.getByRole('button', { name: 'RESTART' })).toBeFocused();
  // Heal the bug, then take TITLE by keyboard: the game runs again from the title.
  await breakFrames(page, 0);
  await page.keyboard.press('Tab');
  await expect(card.getByRole('button', { name: 'TITLE' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(card).toHaveCount(0);
  await expect(page.locator('#titleScreen')).toBeVisible();
  expect(await page.evaluate(() => window.__OT.GameState.status)).toBe('TITLE');
  const p0 = await frameCount(page);
  await nextFrames(page, 5);
  expect(await frameCount(page)).toBeGreaterThan(p0);
  // 30+ bad frames log one line per 10 s (two if a starved runner took longer), and nothing else.
  expect(injected(problems).length).toBeGreaterThanOrEqual(1);
  expect(injected(problems).length).toBeLessThanOrEqual(2);
  expect(realProblems(problems)).toEqual([]);
});

test('RESTART reloads, by tap', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const problems = watchPage(page);
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT && window.__OT.GameState);
  await breakFrames(page, -1);
  const card = page.locator(CARD);
  await expect(card).toBeVisible(SHOWN);
  const nav = page.waitForRequest((r) => r.isNavigationRequest() && r.frame() === page.mainFrame());
  await card.getByRole('button', { name: 'RESTART' }).tap();
  await nav;
  expect(realProblems(problems)).toEqual([]);
  await context.close();
});

test('the pad drives the card: B is TITLE, A is the focused button', async ({ page }) => {
  // A fake standard pad: the test flips buttons on it.
  await page.addInitScript(() => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
    const pad = { id: 'test pad', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons, timestamp: 0 };
    window.__pad = pad;
    navigator.getGamepads = () => [pad, null, null, null];
  });
  const problems = watchPage(page);
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT && window.__OT.ready && window.__OT.ready());
  await page.evaluate(() => window.__OT.startRace({ mode: 'INFINITE' }));
  await racing(page);
  // A held as gas when the card comes up must be let go before it counts.
  await page.evaluate(() => { window.__pad.buttons[0].pressed = true; });
  await breakFrames(page, -1);
  const card = page.locator(CARD);
  await expect(card).toBeVisible(SHOWN);
  await nextFrames(page, 4);
  await expect(card).toBeVisible(SHOWN); // the held A did nothing
  await breakFrames(page, 0);
  const press = async (i) => {
    await page.evaluate((i) => { window.__pad.buttons[i].pressed = true; }, i);
    await nextFrames(page, 3);
    await page.evaluate((i) => { window.__pad.buttons[i].pressed = false; }, i);
    await nextFrames(page, 3);
  };
  await page.evaluate(() => { window.__pad.buttons[0].pressed = false; });
  await nextFrames(page, 3);
  await press(1); // B
  await expect(card).toHaveCount(0);
  await expect(page.locator('#titleScreen')).toBeVisible();
  // Again, and this time A on the focused RESTART reloads.
  await breakFrames(page, -1);
  await expect(card).toBeVisible(SHOWN);
  const nav = page.waitForRequest((r) => r.isNavigationRequest() && r.frame() === page.mainFrame());
  await page.evaluate(() => { window.__pad.buttons[0].pressed = true; }); // A: the reload ends the page
  await nav;
  expect(realProblems(problems)).toEqual([]);
});

test('FRAME RATE 30: skipped frames do not hide a run of bad ones', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT && window.__OT.gfx && window.__OT.gfx());
  await page.evaluate(() => window.__OT.gfx().setFps('30'));
  await breakFrames(page, -1);
  await expect(page.locator(CARD)).toBeVisible(SHOWN);
  expect(realProblems(problems)).toEqual([]);
});

test('a live race stays PLAYING under the card, and Enter still presses its buttons', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT && window.__OT.ready && window.__OT.ready());
  await page.evaluate(() => window.__OT.startRace({ mode: 'INFINITE' }));
  await racing(page);
  await page.evaluate(() => { window.__OT.GameState.mode = 'LIVE'; }); // live races can't pause
  await breakFrames(page, -1);
  const card = page.locator(CARD);
  await expect(card).toBeVisible(SHOWN);
  expect(await page.evaluate(() => window.__OT.GameState.status)).toBe('PLAYING');
  // Tab stays on the card's two buttons (it is modal).
  await expect(card.getByRole('button', { name: 'RESTART' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(card.getByRole('button', { name: 'TITLE' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(card.getByRole('button', { name: 'RESTART' })).toBeFocused();
  const nav = page.waitForRequest((r) => r.isNavigationRequest() && r.frame() === page.mainFrame());
  await page.keyboard.press('Enter');
  await nav;
  expect(realProblems(problems)).toEqual([]);
});

test('the card is modal to taps, Escape is TITLE, and a fault that persists brings it back', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT && window.__OT.GameState);
  await breakFrames(page, -1);
  const card = page.locator(CARD);
  await expect(card).toBeVisible(SHOWN);
  // A tap away from the card lands on the backdrop, not the title's PLAY behind it.
  const hit = await page.evaluate(() => document.elementFromPoint(20, innerHeight / 2).closest('[role="dialog"]') !== null);
  expect(hit).toBe(true);
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  expect(await page.evaluate(() => window.__OT.GameState.status)).toBe('TITLE');
  // Still broken: 30 more bad frames and the card is back.
  await expect(card).toBeVisible(SHOWN);
  expect(realProblems(problems)).toEqual([]);
});
