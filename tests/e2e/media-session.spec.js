// Ticket 0359: a headset button, a keyboard media key or the lock screen's ⏸ pauses a solo
// race with the panel up (RESUME), ▶ resumes it, and the OS card shows the game's title.
// The handlers are captured from navigator.mediaSession.setActionHandler and called directly.
import { test, expect } from '@playwright/test';
import { APP, watchPage, nextFrames, racing } from './helpers.js';

test.use({ viewport: { width: 1280, height: 720 } });

const capture = (page) => page.addInitScript(() => {
  window.__ms = {};
  const ms = navigator.mediaSession;
  if (!ms) return;
  const real = ms.setActionHandler.bind(ms);
  ms.setActionHandler = (action, fn) => { window.__ms[action] = fn; return real(action, fn); };
});

async function race(page, query = '?debug') {
  await page.goto(`${APP}${query}`);
  await page.evaluate(() => window.__OT.ready());
  await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
  await racing(page);
  await page.keyboard.press('ArrowRight'); // a first gesture loads the media-session chunk
}
const status = (page) => page.evaluate(() => window.__OT.GameState.status);
const press = (page, action) => page.evaluate((a) => window.__ms[a](), action);

test('⏸ pauses with RESUME up, ▶ resumes; the OS card names the game', async ({ page }) => {
  const problems = watchPage(page);
  await capture(page);
  await race(page);
  await page.waitForFunction(() => window.__ms.pause && window.__ms.play);
  const meta = await page.evaluate(() => {
    const m = navigator.mediaSession.metadata;
    return { title: m.title, artist: m.artist, art: m.artwork.map((a) => new URL(a.src).origin === location.origin && new URL(a.src).pathname) };
  });
  expect(meta.title).toBe('OUTATIME 88');
  expect(meta.artist).toMatch(/\S/);
  expect(meta.art).toEqual(['/outatime/icons/icon-192.png']);
  await expect.poll(() => page.evaluate(() => navigator.mediaSession.playbackState)).toBe('playing');

  await press(page, 'pause');
  await expect.poll(() => status(page)).toBe('PAUSED');
  await expect(page.locator('#settingsModal')).toBeVisible();
  await expect(page.locator('#btnSettingsDone')).toHaveText(/RESUME/);
  expect(await page.evaluate(() => navigator.mediaSession.playbackState)).toBe('paused');

  await press(page, 'play');
  await expect(page.locator('#settingsModal')).toBeHidden();
  await expect.poll(() => status(page)).toBe('PLAYING');
  // Through the 0231 beat, then the race moves again.
  await page.waitForFunction(() => window.__OT.GameState.resumeBeat === 0);
  const t0 = await page.evaluate(() => window.__OT.GameState.raceTime);
  await page.waitForFunction((t) => window.__OT.GameState.raceTime > t + 0.2, t0);
  expect(problems).toEqual([]);
});

test('▶ leaves a pause alone when the panel is not the sheet up (touch-controls editor) or the page is hidden', async ({ page }) => {
  await capture(page);
  await race(page);
  await page.waitForFunction(() => window.__ms.pause);
  await press(page, 'pause');
  await expect.poll(() => status(page)).toBe('PAUSED');
  // The panel is a lazy chunk: wait until it is up, or its late open() un-hides it after the
  // test hides it (caught by the CI flake guard, 1 in 5).
  await expect(page.locator('#settingsModal')).toBeVisible();
  // The layout editor hides the panel and keeps the race PAUSED (settings-ui registerControlsEditor).
  await page.evaluate(() => document.getElementById('settingsModal').classList.add('hidden'));
  await press(page, 'play');
  await nextFrames(page, 3);
  expect(await status(page)).toBe('PAUSED');
  // Panel back but the page hidden (phone locked): a headset's ▶ does not resume either.
  await page.evaluate(() => {
    document.getElementById('settingsModal').classList.remove('hidden');
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
  });
  await press(page, 'play');
  await nextFrames(page, 3);
  expect(await status(page)).toBe('PAUSED');
});

test('a live race ignores ⏸ and ▶', async ({ page }) => {
  await capture(page);
  await race(page);
  await page.waitForFunction(() => window.__ms.pause);
  await page.evaluate(() => { window.__OT.GameState.mode = 'LIVE'; });
  await press(page, 'pause');
  await nextFrames(page, 3);
  expect(await status(page)).toBe('PLAYING');
  await expect(page.locator('#settingsModal')).toBeHidden();
});

test('TV screen: the chunk never loads, no handlers', async ({ page }) => {
  await capture(page);
  await race(page, '?tv&debug');
  await nextFrames(page, 5);
  expect(await page.evaluate(() => Object.keys(window.__ms))).toEqual([]);
});
