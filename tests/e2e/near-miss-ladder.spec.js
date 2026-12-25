// Near-miss pitch ladder (ticket 0381): each traffic near-miss in a chain rings the coin chime one
// step higher, and the first one after the chain lapses is back at the base. Through the ?debug
// hooks: one traffic car is held just outside the player's side at speed (as in mute-audit.spec),
// and SoundEngine.sample is stubbed to record the playback rate it is asked for (no real audio).
import { test, expect } from '@playwright/test';
import { APP, watchPage, racing } from './helpers.js';

test('near-miss chimes climb through a chain and fall back after a lapse, even with the combo alive', async ({ page }) => {
  test.setTimeout(90000);
  const problems = watchPage(page);
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT);
  await page.locator('#btnStartRace').click();
  await racing(page, { timeout: 30000 });
  const out = await page.evaluate(() => new Promise((resolve) => {
    const OT = window.__OT, g = OT.GameState, lt = OT.traffic(), se = OT.audio();
    // The ladder's rates are exact powers of two; a coin pickup's random 0.96-1.04 never is.
    const LADDER = [0, 2, 4, 7, 9, 12, 14, 16].map((s) => 2 ** (s / 12));
    const rates = [];
    se.sample = (name, rate) => { if (name === 'coin' && LADDER.includes(rate)) rates.push(rate); return true; };
    const tr = lt.traffic[0];
    tr.nearMissed = false;
    const t0 = g.raceTime; // a sim-time budget: a starved runner steps slowly
    let phase = 'chain', lapseAt = -1, beforeLapse = 0, afterLapse = 0, holdAt = -1, comboAtEnd = 0;
    (function tick() {
      if (g.raceTime - t0 > 40 || g.status !== 'PLAYING') { OT.pause(); resolve({ rates, phase, timeout: true }); return; }
      if (phase === 'chain' && rates.length >= 3) {
        phase = 'lapse'; beforeLapse = rates.length; g.comboTimer = 0.001;
        lapseAt = g.raceTime;
      }
      if (phase === 'lapse') {
        // Wait for the lapse (combo back to x1) and a little sim time, holding the car away.
        tr.offset = tr.prevOffset = g.playerX > 0 ? -0.9 : 0.9;
        if (g.combo === 1 && g.raceTime - lapseAt > 0.2) { phase = 'again'; tr.nearMissed = false; }
      }
      if (phase === 'again' && rates.length >= beforeLapse + 2) { phase = 'hold'; afterLapse = rates.length; holdAt = g.raceTime; }
      if (phase === 'hold') {
        // No near-miss for 5.5 s while the combo stays alive (as coins keep it): the chain lapsed all the same.
        g.comboTimer = 9; g.combo = Math.max(g.combo, 3);
        tr.offset = tr.prevOffset = g.playerX > 0 ? -0.9 : 0.9;
        if (g.raceTime - holdAt > 5.5) { phase = 'final'; tr.nearMissed = false; }
      }
      if (phase === 'final' && rates.length > afterLapse) { comboAtEnd = g.combo; OT.pause(); resolve({ rates, phase, beforeLapse, afterLapse, comboAtEnd }); return; }
      if (phase !== 'lapse' && phase !== 'hold' && tr.nearMissed) tr.nearMissed = false; // the next pass counts again
      if (phase !== 'lapse' && phase !== 'hold') {
        // Beside the car, just outside contact (the near-miss band is 0.18 past it), at speed.
        g.speed = Math.max(g.speed, 70);
        tr.idle = false; tr.takenDown = false; tr.active = true; tr.hitCount = 0;
        tr.vz = 0; tr.worldZ = tr.prevZ = g.visualPlayerZ || tr.worldZ;
        tr.offset = tr.prevOffset = g.playerX + (g.playerX > 0 ? -1 : 1) * (0.14 + tr.halfW + 0.06);
      }
      requestAnimationFrame(tick);
    })();
  }));
  expect(out.timeout, JSON.stringify(out)).toBeFalsy();
  const r = out.rates;
  // The chain: the first chime is the plain one, and each next one is strictly higher.
  expect(r[0]).toBe(1);
  expect(r[1]).toBeGreaterThan(r[0]);
  expect(r[2]).toBeGreaterThan(r[1]);
  // After the lapse: back at the base, and climbing again.
  expect(r[out.beforeLapse]).toBe(1);
  expect(r[out.beforeLapse + 1]).toBeGreaterThan(1);
  // After 5.5 s with no near-miss, the combo still alive: back at the base.
  expect(out.comboAtEnd).toBeGreaterThan(1);
  expect(r[out.afterLapse]).toBe(1);
  expect(problems).toEqual([]);
});
