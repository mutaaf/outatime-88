// Warp approach riser (ticket 0367): with the meter warp-ready, the last 10 mph before 88 have a
// tone of their own that climbs an octave; under 78 mph, without a ready meter, muted, paused or
// once the warp fires it is silent, and it is one voice for the whole session.
import { test, expect } from '@playwright/test';
import { APP, watchPage, racing, nextFrames } from './helpers.js';

async function startRace(page) {
  await page.goto(`${APP}?debug`);
  await page.locator('#btnStartRace').click(); // a real gesture: the AudioContext may start
  await page.waitForFunction(() => !!window.__OT.audio().tuner, null, { timeout: 20_000 });
  await racing(page);
}

/** Hold speed and a warp-ready meter (96: over the 92 boost-warp line, under the 100 auto warp). */
const hold = (page, mph, flux = 96) => page.evaluate(([mph, flux]) => {
  const g = window.__OT.GameState;
  clearInterval(window.__hold);
  const set = () => { g.speed = mph; g.fluxCharge = flux; g.sinceWarp = 13; g.invulnTimer = 30; g.hp = g.maxHp; };
  set();
  window.__hold = setInterval(set, 10);
}, [mph, flux]);
const riser = (page) => page.evaluate(() => {
  const s = window.__OT.audio().tuner.st;
  return { on: s.warpOn, rate: s.warpRate, gain: s.warp, starts: s.warpStarts, ready: window.__OT.GameState.warpReady };
});

test('the riser sounds from 78 mph with a ready meter, climbs with speed, and stops under 78', async ({ page }) => {
  const problems = watchPage(page);
  await startRace(page);
  await hold(page, 84);
  await expect.poll(async () => (await riser(page)).on, { timeout: 8000 }).toBe(true);
  const a = await riser(page);
  expect(a.ready).toBe(true);
  expect(a.rate).toBeGreaterThan(1);
  expect(a.rate).toBeLessThan(2);
  expect(a.gain).toBeGreaterThan(0);

  await hold(page, 85.5); // under the fade, well clear of 88 so nothing can warp between holds
  await expect.poll(async () => (await riser(page)).rate, { timeout: 5000 }).toBeGreaterThan(a.rate);

  await hold(page, 70);
  await expect.poll(async () => (await riser(page)).on, { timeout: 5000 }).toBe(false);
  // Back up again: the same voice comes back, no new nodes.
  await hold(page, 82);
  await expect.poll(async () => (await riser(page)).on, { timeout: 5000 }).toBe(true);
  await nextFrames(page, 10);
  expect((await riser(page)).starts).toBe(1);

  // A meter that is not warp-ready keeps it silent at the same speed.
  await hold(page, 84, 60);
  await expect.poll(async () => (await riser(page)).on, { timeout: 5000 }).toBe(false);
  await page.evaluate(() => clearInterval(window.__hold));
  expect(problems).toEqual([]);
});

test('reduced motion keeps it (it is sound, not motion)', async ({ page }) => {
  const problems = watchPage(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await startRace(page);
  await page.waitForFunction(() => window.__OT.GameState.reducedMotion, null, { timeout: 5000 });
  await hold(page, 84);
  await expect.poll(async () => (await riser(page)).on, { timeout: 8000 }).toBe(true);
  await page.evaluate(() => clearInterval(window.__hold));
  expect(problems).toEqual([]);
});

test('muted and paused: silent; unmuted it comes back', async ({ page }) => {
  const problems = watchPage(page);
  await startRace(page);
  await page.evaluate(() => window.__OT.audio().setMuted(true));
  await hold(page, 84);
  await page.waitForFunction(() => window.__OT.GameState.warpReady, null, { timeout: 8000 });
  await nextFrames(page, 10);
  expect(await riser(page)).toMatchObject({ on: false, starts: 0 });
  await page.evaluate(() => window.__OT.audio().setMuted(false));
  await expect.poll(async () => (await riser(page)).on, { timeout: 5000 }).toBe(true);

  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__OT.GameState.status === 'PAUSED', null, { timeout: 5000 });
  await expect.poll(async () => (await riser(page)).on, { timeout: 5000 }).toBe(false);
  await page.evaluate(() => clearInterval(window.__hold));
  expect(problems).toEqual([]);
});

test('the warp itself cuts it on the first frame', async ({ page }) => {
  const problems = watchPage(page);
  await startRace(page);
  await hold(page, 86);
  await expect.poll(async () => (await riser(page)).on, { timeout: 8000 }).toBe(true);
  // Full meter at 88: the race step fires the warp; the riser is off the next audio frame.
  await page.evaluate(() => {
    clearInterval(window.__hold);
    const g = window.__OT.GameState;
    g.fluxCharge = 100; g.speed = 90; g.sinceWarp = 13;
  });
  await page.waitForFunction(() => window.__OT.GameState.warpActiveTimer > 0, null, { timeout: 5000 });
  await nextFrames(page, 1);
  expect((await riser(page)).on).toBe(false);
  expect(problems).toEqual([]);
});
