// Ticket 0362: a jump or slide the game has already paid for can't also crash you on the same
// obstacle. The test holds one obstacle on the car (every step overlaps it), credits the move
// (car high for a low bar, drift held for a high gate), then lets go while it still overlaps:
// no hit, no damage, no crash line. An uncredited approach and a dodge you steer back into
// still hit, as before. Sim steps drive every phase, not the wall clock.
import { test, expect } from '@playwright/test';
import { APP, watchPage, racing } from './helpers.js';

/** Hold a `type` obstacle on the car, one sim step at a time (window.__OT.sim, so a starved
 *  runner can't skip a phase). `move` ('jump' | 'slide' | 'dodge' | null) runs first until it is
 *  credited (ob.nearMissed), then the car lets go for 0.4 s of sim time with the obstacle still
 *  on it. HP and combo are not topped up while letting go, so a hit shows in them. */
async function overlap(page, type, move) {
  return page.evaluate(([type, move]) => {
    const OT = window.__OT, { GameState: g, InputState: inp } = OT, t = OT.traffic();
    let ob = t.obstacles.find((o) => o.type === type);
    if (!ob) { ob = t.createObstacleBody(t.obstacles.length, type, g.trackPos + 60000, 0); t.obstacles.push(ob); }
    ob.reset(t.obstacleOpts(t.obstacles.indexOf(ob), type, g.trackPos + 60000, 0));
    g.hitShockwaves.length = 0;
    g.hp = g.maxHp;
    const away = (o) => { o.worldZ = g.trackPos + 90000; if (o.prevZ !== undefined) o.prevZ = o.worldZ; };
    let phase = move ? 'credit' : 'let-go', creditLabels = [], combo0 = 3, minCombo = Infinity, minHp = Infinity, steps = 0;
    if (!move) g.combo = combo0;
    const t0 = g.raceTime;
    const hold = () => {
      if (phase === 'credit' && ob.nearMissed) {
        phase = 'let-go'; creditLabels = g.hitShockwaves.map((s) => s.label || ''); g.combo = combo0 = Math.max(g.combo, 3);
      }
      inp.down = phase === 'credit' && move === 'slide'; inp.touchDown = false;
      g.invulnTimer = 0; g.shieldTimer = 0; g.agroTimer = 0; g.warpActiveTimer = 0; g.speed = 60;
      if (phase === 'credit') g.hp = g.maxHp;
      for (const o of t.obstacles) if (o !== ob) away(o);
      for (const c of t.traffic) c.worldZ = g.trackPos + 90000;
      for (const c of t.racers) c.worldZ = g.trackPos + 90000;
      if (phase === 'credit' && move === 'jump') g.playerY = 200;
      if (phase === 'let-go' && g.playerY > 0) { g.playerY = 0; g.playerVY = 0; }
      ob.worldZ = ob.prevZ = g.visualPlayerZ || g.trackPos + 1250; ob.y = 0;
      ob.offset = phase === 'credit' && move === 'dodge' ? g.playerX + 0.6 : g.playerX;
      ob.homeZ = ob.worldZ; ob.homeOffset = ob.offset; // placed, not knocked loose: a full hit, not a debris bounce
    };
    const watch = () => { hold(); if (phase === 'let-go') { steps++; minCombo = Math.min(minCombo, g.combo); minHp = Math.min(minHp, g.hp); } };
    try {
      for (let n = 0; phase === 'credit' && n < 8 * 120; n++) OT.sim(1, hold);
      if (phase === 'credit') return { err: `never credited in ${(g.raceTime - t0).toFixed(1)} s (${g.status})` };
      const tLet = g.raceTime;
      while (g.raceTime - tLet < 0.4 && ob.hitCount === 0 && g.status === 'PLAYING') OT.sim(1, watch);
      watch(); // the last step's results
      return {
        hits: ob.hitCount, steps, minHp, maxHp: g.maxHp, combo0, minCombo, creditLabels,
        labels: g.hitShockwaves.map((s) => s.label || ''),
      };
    } finally { inp.down = false; ob.offset = 0.9; away(ob); OT.release(); }
  }, [type, move]);
}

test.use({ viewport: { width: 1280, height: 720 } });

test('a credited jump or slide is final; an uncredited one or a steered-back dodge still hits', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto(`${APP}?debug`);
  await page.locator('#btnStartRace').click();
  await racing(page);

  const jump = await overlap(page, 'LOW_LASER_BAR', 'jump');
  expect(jump.err).toBeUndefined();
  expect(jump.creditLabels.some((l) => /JUMP CLEARED/.test(l))).toBe(true);
  expect(jump.hits).toBe(0);
  expect(jump.steps).toBeGreaterThan(10);
  expect(jump.labels.some((l) => /BLOCKED|IMPACT/.test(l))).toBe(false);
  expect(jump.minHp).toBe(jump.maxHp);
  expect(jump.minCombo).toBeGreaterThanOrEqual(jump.combo0);

  const slide = await overlap(page, 'HIGH_LIGHT_GATE', 'slide');
  expect(slide.err).toBeUndefined();
  expect(slide.creditLabels.some((l) => /SLIDE UNDER/.test(l))).toBe(true);
  expect(slide.hits).toBe(0);
  expect(slide.steps).toBeGreaterThan(10);
  expect(slide.labels.some((l) => /BLOCKED|IMPACT/.test(l))).toBe(false);
  expect(slide.minHp).toBe(slide.maxHp);
  expect(slide.minCombo).toBeGreaterThanOrEqual(slide.combo0);

  // Never jumped: the bar still blocks you.
  const plain = await overlap(page, 'LOW_LASER_BAR', null);
  expect(plain.err).toBeUndefined();
  expect(plain.hits).toBeGreaterThan(0);
  expect(plain.minCombo).toBe(1);

  // Dodged beside the gate, then steered back into it: still a hit.
  const dodge = await overlap(page, 'HIGH_LIGHT_GATE', 'dodge');
  expect(dodge.err).toBeUndefined();
  expect(dodge.hits).toBeGreaterThan(0);

  expect(problems).toEqual([]);
});
