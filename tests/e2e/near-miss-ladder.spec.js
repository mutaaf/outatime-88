// Near-miss pitch ladder (ticket 0381): each traffic near-miss in a chain rings the coin chime one
// step higher, the first one after the chain lapses is back at the base, and so is one after 5 s
// with no near-miss while coins keep the combo alive. Through the ?debug hooks: one traffic car is
// held just outside the player's side at speed (as in mute-audit.spec), and SoundEngine.sample is
// stubbed to record the playback rate it is asked for (no real audio). Driven one sim step at a
// time with __OT.sim(1, cb) (docs/LESSONS.md 2026-12-17): placement and holds apply every step, so
// a slow runner's multi-step frames can't let the car drift into the traffic car between them.
import { test, expect } from '@playwright/test';
import { APP, watchPage, racing } from './helpers.js';

test('near-miss chimes climb through a chain and fall back after a lapse, even with the combo alive', async ({ page }) => {
  test.setTimeout(90000);
  const problems = watchPage(page);
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT);
  await page.locator('#btnStartRace').click();
  await racing(page, { timeout: 30000 });
  const out = await page.evaluate(() => {
    const OT = window.__OT, g = OT.GameState, lt = OT.traffic(), se = OT.audio();
    // The ladder's rates are exact powers of two; a coin pickup's random 0.96-1.04 never is.
    const LADDER = [0, 2, 4, 7, 9, 12, 14, 16].map((s) => 2 ** (s / 12));
    const rates = [];
    let lastRing = -Infinity;
    se.sample = (name, rate) => { if (name === 'coin' && LADDER.includes(rate)) { rates.push(rate); lastRing = g.raceTime; } return true; };
    const tr = lt.traffic[0];
    const away = () => { tr.offset = tr.prevOffset = g.playerX > 0 ? -0.9 : 0.9; };
    const beside = () => {
      // Beside the car, just outside contact (the near-miss band is 0.18 past it), at speed.
      g.speed = Math.max(g.speed, 70);
      tr.idle = false; tr.takenDown = false; tr.active = true; tr.hitCount = 0;
      tr.vz = 0; tr.worldZ = tr.prevZ = g.visualPlayerZ || tr.worldZ;
      tr.offset = tr.prevOffset = g.playerX + (g.playerX > 0 ? -1 : 1) * (0.14 + tr.halfW + 0.06);
      if (tr.nearMissed) tr.nearMissed = false; // the next step's pass counts again
    };
    // Inside a chain, keep the combo off x1 so a stray obstacle dodge (combo = 1 + streak/2) or bump
    // can't end the chain the test is building; the lapse and the hold are the only ways out here.
    const chain = () => { g.comboTimer = 9; g.combo = Math.max(g.combo, 2); };
    let phase = 'chain', lapseAt = -1, beforeLapse = 0, afterLapse = 0;
    for (let i = 0; i < 6000 && g.status === 'PLAYING'; i++) {
      OT.sim(1, () => {
        if (phase === 'chain' && rates.length >= 3) { phase = 'lapse'; beforeLapse = rates.length; g.comboTimer = 0.001; lapseAt = g.raceTime; }
        if (phase === 'lapse' && g.combo === 1 && g.raceTime - lapseAt > 0.2) phase = 'again';
        if (phase === 'again' && rates.length >= beforeLapse + 2) phase = 'hold';
        // No near-miss chime for 5.5 s (timed from the last one: another car on the road can still
        // ring one early in the hold) while the combo stays alive, as coins keep it: the chain lapsed.
        if (phase === 'hold' && g.raceTime - lastRing > 5.5) { phase = 'final'; afterLapse = rates.length; }
        if (phase === 'lapse') away();
        else if (phase === 'hold') { away(); chain(); }
        else { beside(); chain(); }
      });
      if (phase === 'final' && rates.length > afterLapse) break;
    }
    const res = { rates, phase, beforeLapse, afterLapse, combo: g.combo, done: phase === 'final' && rates.length > afterLapse };
    OT.release(); OT.pause();
    return res;
  });
  expect(out.done, JSON.stringify(out)).toBe(true);
  const r = out.rates;
  // The chain: the first chime is the plain one, and each next one is strictly higher.
  expect(r[0]).toBe(1);
  expect(r[1]).toBeGreaterThan(r[0]);
  expect(r[2]).toBeGreaterThan(r[1]);
  // After the lapse: back at the base, and climbing again.
  expect(r[out.beforeLapse]).toBe(1);
  expect(r[out.beforeLapse + 1]).toBeGreaterThan(1);
  // After 5.5 s with no near-miss, the combo still alive: back at the base.
  expect(out.combo).toBeGreaterThan(1);
  expect(r[out.afterLapse]).toBe(1);
  expect(problems).toEqual([]);
});
