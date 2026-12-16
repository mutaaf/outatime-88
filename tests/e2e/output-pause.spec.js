// Ticket 0358: an audio output going away (headphones out, headset dropped) pauses a solo race
// with the panel up (RESUME), like the 0304 blur pause. Plugging back in never resumes by itself.
// enumerateDevices is stubbed: the real list depends on the machine.
import { test, expect } from '@playwright/test';
import { APP, watchPage, nextFrames, racing } from './helpers.js';

test.use({ viewport: { width: 1280, height: 720 } });

/** Stub the output list: window.__outs sets how many audiooutput entries it returns. */
const stubOutputs = (page, mode = 'ok') => page.addInitScript((mode) => {
  window.__outs = 2;
  window.__outReads = 0;
  const md = navigator.mediaDevices;
  if (mode === 'absent') { Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true }); return; }
  if (!md) return;
  md.enumerateDevices = () => {
    window.__outReads++;
    if (mode === 'reject') return Promise.reject(new DOMException('blocked', 'NotAllowedError'));
    return Promise.resolve(Array.from({ length: window.__outs }, () => ({ kind: 'audiooutput', deviceId: '', label: '', groupId: '' })));
  };
}, mode);

async function race(page) {
  await page.goto(`${APP}?debug`);
  await page.evaluate(() => window.__OT.ready());
  await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
  await racing(page);
  await page.keyboard.press('ArrowRight'); // a first gesture arms the watcher
}
const status = (page) => page.evaluate(() => window.__OT.GameState.status);
const change = (page, n) => page.evaluate((n) => { window.__outs = n; navigator.mediaDevices.dispatchEvent(new Event('devicechange')); }, n);

test('an output going away pauses with RESUME up; one coming back does not resume', async ({ page }) => {
  const problems = watchPage(page);
  await stubOutputs(page);
  await race(page);
  await page.waitForFunction(() => window.__outReads >= 1);
  await change(page, 1);
  await expect.poll(() => status(page)).toBe('PAUSED');
  await expect(page.locator('#settingsModal')).toBeVisible();
  await expect(page.locator('#btnSettingsDone')).toHaveText(/RESUME/);
  expect(await page.evaluate(() => window.__outReads)).toBe(2);

  await change(page, 2);
  await page.waitForFunction(() => window.__outReads >= 3);
  await nextFrames(page, 5);
  expect(await status(page)).toBe('PAUSED');
  expect(problems).toEqual([]);
});

for (const mode of ['absent', 'reject']) {
  test(`mediaDevices ${mode}: no error and the race keeps running`, async ({ page }) => {
    const problems = watchPage(page);
    await stubOutputs(page, mode);
    await race(page);
    if (mode === 'reject') {
      await page.waitForFunction(() => window.__outReads >= 1);
      await change(page, 1);
      await page.waitForFunction(() => window.__outReads >= 2);
    }
    await nextFrames(page, 5);
    expect(await status(page)).toBe('PLAYING');
    await expect(page.locator('#settingsModal')).toBeHidden();
    expect(problems).toEqual([]);
  });
}

test('TV screen: the watcher never loads (the phone is the pad), the race keeps running', async ({ page }) => {
  await stubOutputs(page);
  await page.goto(`${APP}?tv&debug`);
  await page.evaluate(() => window.__OT.ready());
  await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
  await racing(page);
  await page.keyboard.press('ArrowRight');
  await change(page, 1);
  await nextFrames(page, 5);
  expect(await page.evaluate(() => window.__outReads)).toBe(0);
  expect(await status(page)).toBe('PLAYING');
});
