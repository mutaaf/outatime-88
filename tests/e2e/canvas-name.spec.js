// The game canvas is named (ticket 0345): #gameCanvas carries role="img" and an aria-label, so a
// screen reader doesn't land on an unlabelled graphic, and it stays out of the Tab order on the
// title and in a race.
import { test, expect } from '@playwright/test';
import { APP, watchPage, racing } from './helpers.js';

/** Press Tab n times; true if focus ever landed on the game canvas. */
async function tabHitsCanvas(page, n = 5) {
  for (let i = 0; i < n; i++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate(() => document.activeElement === document.getElementById('gameCanvas'))) return true;
  }
  return false;
}

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`game canvas has a role and name and takes no focus at ${viewport.width}x${viewport.height}`, async ({ browser }) => {
    const touch = viewport.width < 500;
    const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch });
    const page = await ctx.newPage();
    const problems = watchPage(page);
    await page.goto(`${APP}?debug`);
    const canvas = page.locator('#gameCanvas');
    await expect(canvas).toHaveAttribute('role', 'img');
    const label = (await canvas.getAttribute('aria-label')) || '';
    expect(label.trim().length).toBeGreaterThan(0);
    const titleLabel = await page.locator('#titleScreen').getAttribute('aria-label');
    expect(label).not.toBe(titleLabel);
    expect(await canvas.getAttribute('tabindex')).toBeNull();
    await expect(page.getByRole('img', { name: label })).toHaveCount(1);

    expect(await tabHitsCanvas(page), 'Tab on the title lands on the canvas').toBe(false);
    await page.evaluate(() => window.__OT.startRace({ mode: 'INFINITE', quick: true }));
    await racing(page);
    expect(await tabHitsCanvas(page), 'Tab in a race lands on the canvas').toBe(false);

    expect(problems).toEqual([]);
    await ctx.close();
  });
}
