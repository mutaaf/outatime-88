// Ticket 0356: an Endless run caught by the Time Storm names the cause once on the results
// card (the red death card), not again in the badge above it, on desktop and on a phone.
import { test, expect } from '@playwright/test';
import { APP, watchPage } from './helpers.js';

const G = (page, fn, arg) => page.evaluate(fn, arg);
const CAUSE = 'CAUGHT BY THE TIME STORM';

for (const size of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`a Storm death says the cause once at ${size.width}x${size.height}`, async ({ page }) => {
    const problems = watchPage(page);
    await page.setViewportSize(size);
    const save = { onboarded: true, fluxCoins: 0, endless: { bestDistance: 0, bestTier: 0, runs: 3, hz: { seen: {}, deaths: { STORM: 1 } } } };
    await page.addInitScript((s) => localStorage.setItem('outatime_cruisn_88_save_v2', JSON.stringify(s)), save);
    await page.goto(`${APP}?debug`);
    await page.locator('#btnStartRace').click();
    await page.waitForFunction(() => window.__OT.GameState.racePhase === 'RACING' && window.__OT.GameState.status === 'PLAYING' && window.__OT.GameState.hz);
    await G(page, () => { window.__OT.GameState.invulnTimer = 60; window.__OT.GameState.speed = 0; window.__OT.runner().storm.gap = 0.01; });
    await page.waitForFunction(() => window.__OT.GameState.status === 'GAMEOVER', null, { timeout: 12000 });
    await expect(page.locator('#hzCause')).toBeVisible();
    await expect(page.locator('#endModalBadge')).toHaveText('ENDLESS RUN OVER');
    const text = await page.locator('#gameOverModal').innerText();
    expect(text.split(CAUSE)).toHaveLength(2);
    // The tip and the running count still show.
    await expect(page.locator('#hzCause')).toContainText('TIP:');
    await expect(page.locator('#hzCause')).toContainText('(2× so far)');
    expect(problems).toEqual([]);
  });
}
