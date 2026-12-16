import { test, expect } from '@playwright/test';
import { APP, watchPage } from './helpers.js';

// 0361: GameState.chassisRoll is a spring in radians (race-step.js rests it at
// lateral.load * 0.09; src/render/player.js adds it to the 2D rotation as radians). The 3D view
// used to multiply it by DEG, so the 3D car never leaned. The title doesn't step the sim, so a
// forced chassisRoll holds while the view draws it; stats.roll is the roll it posed the car with.
const DEG = 180 / Math.PI;

async function rollFor(page, value) {
  return page.evaluate(async (v) => {
    const s = window.__OT.GameState;
    s.chassisRoll = v;
    s.stuntSpinAngle = 0;
    const stats = window.__OT.view().stats;
    const f = stats.frames;
    while (stats.frames < f + 2) await new Promise((r) => requestAnimationFrame(r));
    return stats.roll;
  }, value);
}

test('3D: the car body leans by the chassis roll in radians, and a wobble stays bounded', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto(APP + '?debug&view=3d');
  await page.waitForFunction(() => {
    const v = window.__OT && window.__OT.view();
    return v && v.mode === '3d' && v.stats && v.stats.frames > 2;
  }, null, { timeout: 20_000 });

  expect(Math.abs(await rollFor(page, 0)) * DEG).toBeLessThan(0.01);
  // A full-load corner rests at 0.09 rad: the body leans 4-6 degrees (away from the turn, as in 2D).
  const corner = (await rollFor(page, 0.09)) * DEG;
  expect(Math.abs(corner)).toBeGreaterThan(4);
  expect(Math.abs(corner)).toBeLessThan(6);
  expect(Math.sign(corner)).toBe(-1);
  expect((await rollFor(page, -0.09)) * DEG).toBeCloseTo(-corner, 5);
  // Side-slam kicks (roll velocity 16-22) overshoot the spring to ~0.9 rad and more: never past 20.
  for (const big of [0.5, 1.2, -3]) expect(Math.abs(await rollFor(page, big)) * DEG).toBeLessThan(20);
  expect(problems).toEqual([]);
});
