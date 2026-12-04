import { test, expect } from '@playwright/test';
import { APP, watchPage, racing, nextFrames, simWait } from './helpers.js';

// Ticket 0331: a blocked Gamepad API (embedded without the `gamepad` permission, a strict
// privacy mode) makes navigator.getGamepads() throw a SecurityError. The menu pad poll re-arms
// every frame, so one bare call was an error per frame. Every read goes through readPads().

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test('a blocked Gamepad API: title, race, pause and results with zero errors', async ({ page }) => {
  await page.addInitScript(() => {
    const blocked = () => { throw new DOMException('getGamepads is not allowed in this document', 'SecurityError'); };
    Object.defineProperty(Navigator.prototype, 'getGamepads', { value: blocked, configurable: true, writable: true });
  });
  const problems = watchPage(page);
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT && window.__OT.ready && window.__OT.ready());
  await nextFrames(page, 10); // the title's menu pad poll runs every frame
  expect(problems).toEqual([]);

  await page.evaluate(() => window.__OT.startRace({ mode: 'INFINITE' }));
  await racing(page);
  await simWait(page, 1);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__OT.GameState.status === 'PAUSED');
  await nextFrames(page, 10); // the pause sheet's pad poll
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__OT.GameState.status === 'PLAYING');
  await simWait(page, 0.5);

  await page.evaluate(() => window.__OT.finishRun());
  await expect(page.locator('#gameOverModal')).toBeVisible({ timeout: 15000 });
  await nextFrames(page, 10); // the results card's pad poll
  expect(problems).toEqual([]);
});
