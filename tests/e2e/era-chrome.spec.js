// Ticket 0327: the phone's browser bar (<meta name="theme-color">) takes the colour of the era
// you warped into, and is the page's own #05050d again on the title. Change-only writes.
import { test, expect } from '@playwright/test';
import { APP, watchPage, nextFrames, racing } from './helpers.js';
import { ERAS } from '../../src/data.js';
import { ERA_PALETTES } from '../../src/era-palettes.js';

const DEFAULT = '#05050d';

/** Force one warp (re-armed on every poll: a bump can drain the meter before the check runs). */
async function warp(page) {
  const before = await page.evaluate(() => window.__OT.GameState.timeWarps);
  await page.waitForFunction((b) => {
    const g = window.__OT.GameState;
    if (g.timeWarps > b) return true;
    g.fluxCharge = 100; g.speed = 100; g.sinceWarp = 99; g.warpActiveTimer = 0;
    return false;
  }, before, { timeout: 5000 });
}
const theme = (page) => page.evaluate(() => document.querySelector('meta[name="theme-color"]').getAttribute('content'));

for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`a warp tints the browser bar with the new era; the title puts it back (${vp.width}x${vp.height})`, async ({ page }) => {
    const problems = watchPage(page);
    await page.setViewportSize(vp);
    await page.goto(`${APP}?debug`);
    await page.evaluate(() => window.__OT.ready());
    // Count every write to the meta's content, however it is written (same-value writes too).
    await page.evaluate(() => {
      window.__themeWrites = 0;
      new MutationObserver((l) => { window.__themeWrites += l.length; })
        .observe(document.querySelector('meta[name="theme-color"]'), { attributes: true, attributeFilter: ['content'] });
    });
    expect(await theme(page)).toBe(DEFAULT);
    await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
    await racing(page);
    await page.waitForFunction(() => performance.getEntriesByType('resource').some((e) => /\/restart-race-[^/]*\.js/.test(e.name)));
    await nextFrames(page, 3);

    // The era the race started in (2026 on the first campaign track): its horizon glow.
    const horizon = (i) => ERA_PALETTES[ERAS[i].id].horizon;
    const start = await page.evaluate(() => window.__OT.GameState.eraIndex);
    await expect.poll(() => theme(page)).toBe(horizon(start));
    const first = await theme(page);

    await warp(page);
    const fx = await page.evaluate(() => ({ era: window.__OT.GameState.eraIndex, t: window.__OT.GameState.warpFxTimer, c: document.querySelector('meta[name="theme-color"]').getAttribute('content') }));
    expect(fx.era).not.toBe(start);
    if (fx.t > 0.1) expect(fx.c).toBe(first); // held through the warp flash…
    await expect.poll(() => page.evaluate(() => window.__OT.GameState.warpFxTimer)).toBeLessThanOrEqual(0);
    await expect.poll(() => theme(page)).toBe(horizon(fx.era)); // …then the new era's colour
    const writes = await page.evaluate(() => window.__themeWrites);
    await nextFrames(page, 20);
    expect(await page.evaluate(() => window.__themeWrites)).toBe(writes); // change-only: no per-frame write
    expect(writes).toBeLessThanOrEqual(3);

    // Back to the title: the page default again.
    await page.keyboard.press('Escape');
    await expect.poll(() => page.evaluate(() => window.__OT.GameState.status)).toBe('PAUSED');
    await page.locator('#garageModal .quit-home').click();
    await expect.poll(() => page.evaluate(() => window.__OT.GameState.status)).toBe('TITLE');
    await expect.poll(() => theme(page)).toBe(DEFAULT);
    expect(problems).toEqual([]);
  });
}
