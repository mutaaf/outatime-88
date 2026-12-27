// Road-edge cue (ticket 0384): off by default; on, a car held near a wall ticks panned to that
// wall, and in the middle of the road it doesn't. ?debug never sounds the tick, so the test reads
// GameState.edgeTicks / edgePan, which count the ticks the cue chose (src/edge-cue-run.js).
// The cue is stepped from the display loop (restart-race eraFrame), not updateGame, so __OT.sim
// can't drive it (the ticket's test plan): the race runs in real time and a 5 ms interval holds the car.
import { test, expect } from '@playwright/test';
import { APP, watchPage, racing, simWait } from './helpers.js';

/** Hold the player at road offset `x`, 60 mph, not drifting sideways, with no traffic to hit. */
const hold = (page, x) => page.evaluate((x) => {
  const g = window.__OT.GameState, t = window.__OT.traffic();
  clearInterval(window.__hold);
  window.__hold = setInterval(() => {
    g.invulnTimer = 30; g.hp = g.maxHp; g.speed = 60; g.playerX = x; g.playerVX = 0;
    for (const c of t.traffic) c.worldZ = g.trackPos + 90000;
    for (const c of t.racers) c.worldZ = g.trackPos + 90000;
    for (const o of t.obstacles) o.worldZ = o.prevZ = g.trackPos + 90000;
  }, 5);
}, x);

const edge = (page) => page.evaluate(() => ({ n: window.__OT.GameState.edgeTicks || 0, pan: window.__OT.GameState.edgePan }));
const toggle = async (page) => {
  await page.locator('#btnHudSettings').click();
  await page.locator('#setEdgeCue').click();
  await page.locator('#btnSettingsDone').click();
  await racing(page);
};

for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) test(`the road-edge cue is off by default, then ticks toward the near wall (${vp.width}x${vp.height})`, async ({ page }) => {
  const problems = watchPage(page);
  await page.setViewportSize(vp);
  await page.goto(`${APP}?debug`);
  await page.locator('#btnStartRace').click();
  await racing(page);
  // The chunk is in before we listen for silence (a "never ticks" check on a chunk that never loaded proves nothing).
  await page.waitForFunction(() => performance.getEntriesByType('resource').some((r) => /\/edge-cue-run-[\w-]+\.js$/.test(r.name)));

  await hold(page, -0.65); // 0.9 of the way to the left wall
  await simWait(page, 1);
  expect((await edge(page)).n).toBe(0); // off by default

  await toggle(page);
  await expect.poll(async () => (await edge(page)).n, { timeout: 10000 }).toBeGreaterThan(0);
  expect((await edge(page)).pan).toBe(-1);

  await hold(page, 0.65); // the right wall
  await simWait(page, 1);
  expect((await edge(page)).pan).toBe(1);

  // At most 5 a second, even grinding the wall.
  await hold(page, 0.72);
  await simWait(page, 0.3);
  const g0 = await page.evaluate(() => ({ n: window.__OT.GameState.edgeTicks, t: window.__OT.GameState.raceTime }));
  await simWait(page, 2);
  const g1 = await page.evaluate(() => ({ n: window.__OT.GameState.edgeTicks, t: window.__OT.GameState.raceTime }));
  expect(g1.n - g0.n).toBeGreaterThan(0);
  expect((g1.n - g0.n) / (g1.t - g0.t)).toBeLessThanOrEqual(5);

  // The middle of the road: nothing.
  await hold(page, 0);
  await simWait(page, 0.5);
  const mid = (await edge(page)).n;
  await simWait(page, 1);
  expect((await edge(page)).n).toBe(mid);

  // Paused: nothing, even against the wall.
  await hold(page, -0.7);
  const before = (await edge(page)).n;
  await expect.poll(async () => (await edge(page)).n, { timeout: 10000 }).toBeGreaterThan(before); // ticking here first
  await page.locator('#btnHudSettings').click();
  await expect(page.locator('#setEdgeCue')).toHaveAttribute('aria-checked', 'true');
  const paused = (await edge(page)).n;
  await page.waitForTimeout(800);
  expect((await edge(page)).n).toBe(paused);

  // Off again: the same wall gets nothing.
  await page.locator('#setEdgeCue').click();
  await page.locator('#btnSettingsDone').click();
  await racing(page);
  await simWait(page, 0.5);
  const off = (await edge(page)).n;
  await simWait(page, 1);
  expect((await edge(page)).n).toBe(off);
  await page.evaluate(() => clearInterval(window.__hold));
  expect(problems).toEqual([]);
});
