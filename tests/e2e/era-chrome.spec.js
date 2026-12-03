// Ticket 0327: the phone's browser bar (<meta name="theme-color">) takes the colour of the era
// you warped into, and is the page's own #05050d again on the title. Change-only writes.
import { test, expect } from '@playwright/test';
import { APP, watchPage, nextFrames, racing } from './helpers.js';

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
    // Count every write to the meta's content.
    await page.addInitScript(() => {
      window.__themeWrites = 0;
      const set = Element.prototype.setAttribute;
      Element.prototype.setAttribute = function (k, v) {
        if (k === 'content' && this.getAttribute && this.getAttribute('name') === 'theme-color') window.__themeWrites++;
        return set.call(this, k, v);
      };
    });
    await page.goto(`${APP}?debug`);
    await page.evaluate(() => window.__OT.ready());
    expect(await theme(page)).toBe(DEFAULT);
    await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
    await racing(page);
    await page.waitForFunction(() => performance.getEntriesByType('resource').some((e) => /\/restart-race-[^/]*\.js/.test(e.name)));
    await nextFrames(page, 3);

    // The era the race started in (2026 on the first campaign track): its horizon glow.
    const start = await page.evaluate(() => window.__OT.GameState.eraIndex);
    await expect.poll(() => theme(page)).not.toBe(DEFAULT);
    const first = await theme(page);
    expect(first).toMatch(/^#[0-9a-f]{6}$/i);

    await warp(page);
    expect(await page.evaluate(() => window.__OT.GameState.eraIndex)).not.toBe(start);
    // Held through the warp flash, then the new era's colour.
    await expect.poll(() => page.evaluate(() => window.__OT.GameState.warpFxTimer)).toBeLessThanOrEqual(0);
    await expect.poll(() => theme(page)).not.toBe(first);
    expect(await theme(page)).toMatch(/^#[0-9a-f]{6}$/i);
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
