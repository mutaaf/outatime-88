// Ticket 0368: the screen stays awake mid-race for keyboard and gamepad players, not only on
// phones (touch kit) and the TV. One lock while racing; pause and the title release it; a touch
// context still asks once.
import { test, expect } from '@playwright/test';
import { APP, watchPage, nextFrames, racing } from './helpers.js';

// A fake Screen Wake Lock: counts requests and the locks still held; hiding the tab drops them, as browsers do.
async function stubWakeLock(page) {
  await page.addInitScript(() => {
    const w = (window.__wake = { requests: 0, live: 0, locks: [] });
    const wakeLock = {
      request(type) {
        w.requests++; w.live++;
        let gone = false;
        const fns = [];
        const lock = {
          type, released: false,
          release() { if (!gone) { gone = true; lock.released = true; w.live--; fns.forEach((f) => f()); } return Promise.resolve(); },
          addEventListener(t, f) { if (t === 'release') fns.push(f); },
        };
        w.locks.push(lock);
        return Promise.resolve(lock);
      },
    };
    Object.defineProperty(Navigator.prototype, 'wakeLock', { configurable: true, get: () => wakeLock });
  });
}
const wake = (page) => page.evaluate(() => ({ requests: window.__wake.requests, live: window.__wake.live }));
const status = (page) => page.evaluate(() => window.__OT.GameState.status);
const setHidden = (page, hidden) => page.evaluate((h) => {
  if (h) window.__wake.locks.forEach((l) => l.release());
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);

/** A campaign race past the lights, with the restart-race chunk (which holds the wake glue) in. */
async function race(page) {
  await page.goto(`${APP}?debug`);
  await page.evaluate(() => window.__OT.ready());
  await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
  await racing(page);
  await page.waitForFunction(() => performance.getEntriesByType('resource').some((e) => /\/restart-race-[^/]*\.js/.test(e.name)));
  await nextFrames(page, 3);
}

test.describe('keyboard / gamepad (no touch)', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('a race holds one screen lock; pause, a hidden tab and the title behave', async ({ page }) => {
    const problems = watchPage(page);
    await stubWakeLock(page);
    await race(page);
    await expect.poll(() => wake(page)).toEqual({ requests: 1, live: 1 });
    await nextFrames(page, 10);
    expect((await wake(page)).requests).toBe(1); // once per race, not once a frame

    // Hidden mid-race: the browser drops the lock and a solo race pauses itself, so coming back
    // asks for nothing until the race resumes (a race that keeps stepping re-asks: unit-tested).
    await setHidden(page, true);
    await expect.poll(() => status(page)).toBe('PAUSED');
    expect((await wake(page)).live).toBe(0);
    await setHidden(page, false);
    await nextFrames(page, 5);
    expect(await wake(page)).toEqual({ requests: 1, live: 0 });
    await page.keyboard.press('Escape');
    await expect.poll(() => status(page)).toBe('PLAYING');
    await expect.poll(() => wake(page)).toEqual({ requests: 2, live: 1 });

    // Pause releases it, and a hidden/shown tab while paused asks for nothing.
    await page.keyboard.press('Escape');
    await expect.poll(() => status(page)).toBe('PAUSED');
    await expect.poll(() => wake(page)).toEqual({ requests: 2, live: 0 });
    await setHidden(page, true);
    await setHidden(page, false);
    await nextFrames(page, 5);
    expect(await wake(page)).toEqual({ requests: 2, live: 0 });

    // Resume takes it again; quitting to the title releases it.
    await page.keyboard.press('Escape');
    await expect.poll(() => status(page)).toBe('PLAYING');
    await expect.poll(() => wake(page)).toEqual({ requests: 3, live: 1 });
    await page.keyboard.press('Escape');
    await expect.poll(() => status(page)).toBe('PAUSED');
    await page.locator('#garageModal .quit-home').click();
    await expect.poll(() => status(page)).toBe('TITLE');
    await nextFrames(page, 5);
    expect(await wake(page)).toEqual({ requests: 3, live: 0 });
    expect(problems).toEqual([]);
  });

  test('no wakeLock in the browser: the race runs with zero console errors', async ({ page }) => {
    const problems = watchPage(page);
    await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'wakeLock', { configurable: true, get: () => undefined }); });
    await race(page);
    await nextFrames(page, 10);
    expect(await status(page)).toBe('PLAYING');
    expect(problems).toEqual([]);
  });
});

test.describe('touch device', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the touch kit and the desktop glue never both hold a lock', async ({ page }) => {
    const problems = watchPage(page);
    await stubWakeLock(page);
    await race(page);
    await expect.poll(() => wake(page)).toEqual({ requests: 1, live: 1 });
    await nextFrames(page, 20);
    expect(await wake(page)).toEqual({ requests: 1, live: 1 });
    expect(problems).toEqual([]);
  });
});
