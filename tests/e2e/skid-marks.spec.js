// Skid marks (ticket 0369): a hard drift leaves dark marks on the 2D road at the rear wheels,
// they stay at their track position while the road flows on, and driving straight adds none.
import { test, expect } from '@playwright/test';
import { APP, watchPage } from './helpers.js';

/** Start a race and hold a brake-and-steer power drift at 80 mph (as tyre-smoke.spec does). */
async function startDrift(page) {
  await page.evaluate(() => window.__OT.startRace());
  await page.waitForFunction(() => window.__OT.GameState.status === 'PLAYING' && window.__OT.GameState.racePhase !== 'START', null, { timeout: 15_000 });
  await page.evaluate(() => {
    const g = window.__OT.GameState;
    window.__hold = setInterval(() => { g.speed = 80; g.playerY = 0; g.playerX = 0; g.playerVX = 0; }, 10);
  });
  await page.keyboard.down('ArrowDown');
  await page.keyboard.down('ArrowLeft');
}

for (const [w, h] of [[1280, 720], [390, 844]]) {
  test(`a drift marks the road behind the car and the marks stay put (${w}x${h})`, async ({ page }) => {
    const problems = watchPage(page);
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`${APP}?debug&gfx=high`); // the CI GPU is software, which is tier LOW: no marks there
    await page.waitForFunction(() => window.__OT && window.__OT.smoke() && window.__OT.gfx && window.__OT.gfx());
    await page.evaluate(() => { window.__OT.gfx().sample = () => false; }); // no resolution steps mid-test
    await startDrift(page);
    await page.waitForFunction(() => window.__OT.smoke().skids.count >= 14, null, { timeout: 10_000 });

    // Freeze the frame and redraw it with and without the marks: only the marks may differ.
    const r = await page.evaluate(() => {
      const O = window.__OT, g = O.GameState, sk = O.smoke().skids;
      O.sim(1); // holds the frame loop: from here only a resize redraws
      const now = performance.now();
      Math.random = () => 0.5; performance.now = () => now;
      g.screenShake = 0;
      for (const p of O.smoke().items) p.life = 0; // the smoke over the car's tail would hide what's under it
      const c = document.getElementById('gameCanvas'), ctx = c.getContext('2d');
      const grab = () => { window.dispatchEvent(new Event('resize')); return ctx.getImageData(0, 0, c.width, c.height).data; };
      const changed = (p, q, i) => Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 24;
      const a = grab(), a2 = grab(), a3 = grab(); // the rain and a few other details move per redraw: leave those pixels out
      const z0 = sk.z[0], pos0 = g.trackPos;
      const saved = sk.count;
      sk.count = 0; // hide the marks for one redraw
      const b = grab();
      sk.count = saved;
      let diff = 0, dark = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (changed(a, a2, i) || changed(a, a3, i) || !changed(a, b, i)) continue;
        diff++;
        if (a[i] + a[i + 1] + a[i + 2] < b[i] + b[i + 1] + b[i + 2]) dark++;
      }
      // Drive on (straight) and check the first mark kept its track position.
      clearInterval(window.__hold);
      Object.assign(g, { isDrifting: false, tyreSlip: 0, wheelSpin: 0, braking: false });
      O.sim(20);
      return { diff, dark, px: a.length / 4, z0, z1: sk.z[0], moved: g.trackPos - pos0 };
    });
    expect(r.diff).toBeGreaterThan(r.px * 0.0005); // marks are on screen
    expect(r.diff).toBeLessThan(r.px * 0.05);      // thin strips, not a smear
    expect(r.dark / r.diff).toBeGreaterThan(0.8);  // and they darken the road (a few rain streaks may slip the mask)
    expect(r.moved).toBeGreaterThan(0);
    expect(r.z1).toBe(r.z0);
    await page.evaluate(() => window.__OT.release());
    await page.keyboard.up('ArrowDown');
    await page.keyboard.up('ArrowLeft');
    expect(problems).toEqual([]);
  });
}

test('driving straight at speed leaves no marks (and a drift in the same run does)', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto(`${APP}?debug&gfx=high`); // at LOW (the CI GPU) nothing is ever written, so this could not fail
  await page.waitForFunction(() => window.__OT && window.__OT.smoke() && window.__OT.gfx && window.__OT.gfx());
  await page.evaluate(() => { window.__OT.gfx().sample = () => false; });
  await page.evaluate(() => window.__OT.startRace());
  await page.waitForFunction(() => window.__OT.GameState.status === 'PLAYING' && window.__OT.GameState.racePhase !== 'START' && window.__OT.GameState.raceTime > 0.3, null, { timeout: 15_000 });
  const r = await page.evaluate(() => {
    const O = window.__OT, g = O.GameState, sk = O.smoke().skids;
    sk.clear();
    O.sim(240, () => { g.speed = 70; g.playerX = 0; g.playerVX = 0; g.wheelSpin = 0; g.tyreSlip = 0; g.isDrifting = false; });
    O.release();
    return sk.count;
  });
  expect(r).toBe(0);
  // The same page with a real power drift does mark the road: the check above was live.
  await page.evaluate(() => { const g = window.__OT.GameState; window.__hold = setInterval(() => { g.speed = 80; g.playerY = 0; g.playerX = 0; g.playerVX = 0; }, 10); });
  await page.keyboard.down('ArrowDown');
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(() => window.__OT.smoke().skids.count > 0, null, { timeout: 10_000 });
  await page.keyboard.up('ArrowDown');
  await page.keyboard.up('ArrowLeft');
  await page.evaluate(() => clearInterval(window.__hold));
  expect(problems).toEqual([]);
});
