// Ticket 0380: a rival closing fast from behind shows one chevron at the bottom of its lane, in its
// colour, gone once it is level or falls back, never in the countdown or a pause, static under
// reduced motion, and never on the car or a touch pad. ?debug: __OT.pickupArt().rear counts what
// the 2D road drew (n this frame, frames in all) and where (road buffer px).
import { test, expect } from '@playwright/test';
import { APP, watchPage, racing, nextFrames } from './helpers.js';

const rear = (page) => page.evaluate(() => { const s = window.__OT.pickupArt(); return s && { ...s.rear }; });

/** Hold the first rival `gap` world units behind your rear bumper in lane `lane`, set to `mph`
 *  against your `me` mph, with traffic, obstacles and the other rivals parked far up the road.
 *  Between writes the rival AI drives it as it would (a rival behind you speeds up). */
const hold = (page, gap, lane, mph, me0 = 40) => page.evaluate(([gap, lane, mph, me0]) => {
  const g = window.__OT.GameState, t = window.__OT.traffic();
  const r = t.racers[0];
  clearInterval(window.__hold);
  window.__hold = setInterval(() => {
    g.invulnTimer = 30; g.hp = g.maxHp; g.speed = me0; g.playerX = 0; g.playerVX = 0;
    const me = g.proxMe, z = me && me.z ? me.z : g.trackPos + 1250;
    for (const c of t.traffic) c.worldZ = c.prevZ = g.trackPos + 90000;
    for (const o of t.obstacles) o.worldZ = o.prevZ = g.trackPos + 90000;
    for (const c of t.racers) if (c !== r) c.worldZ = c.prevZ = g.trackPos + 90000;
    r.takenDown = false; r.idle = false;
    r.worldZ = r.prevZ = z - 105 - r.halfL - gap;
    r.offset = r.prevOffset = r.targetOffset = lane;
    r.vz = (mph / me0) * (me && me.vz ? me.vz : 5000);
  }, 5);
}, [gap, lane, mph, me0]);
const release = (page) => page.evaluate(() => clearInterval(window.__hold));
/** Chevrons drawn over the next `n` frames (0 means none in any of them, not just the last). */
const drawnOver = (page, n = 20) => page.evaluate((n) => new Promise((done) => {
  let drawn = 0, left = n;
  (function tick() { drawn += window.__OT.pickupArt().rear.n; if (--left <= 0) done(drawn); else requestAnimationFrame(tick); })();
}), n);

async function race(page, query = '') {
  await page.goto(`${APP}?debug${query}`);
  await page.evaluate(() => window.__OT.ready());
  await page.waitForFunction(() => Boolean(window.__OT.pickupArt()));
  await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
}

for (const vp of [{ width: 1280, height: 720, touch: false }, { width: 390, height: 844, touch: true }]) {
  test.describe(`${vp.width}x${vp.height}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.touch, isMobile: vp.touch });

    test('a closing rival gets one chevron in its lane, clear of the car and the pads; gone when level or falling back', async ({ page }) => {
      const problems = watchPage(page);
      await race(page);
      await racing(page);
      expect(await page.evaluate(() => window.__OT.view().mode)).toBe('2d');
      const id = await page.evaluate(() => window.__OT.traffic().racers[0].id);

      // Right lane, 800 behind, 80 mph against your 40: the chevron shows, right of the car.
      await hold(page, 800, 0.48, 80);
      await expect.poll(async () => (await rear(page)).n, { timeout: 15000 }).toBe(1);
      await nextFrames(page, 3);
      const r = await rear(page);
      expect(r.id).toBe(id);
      const car = await page.evaluate(() => ({ ...window.__OT.GameState.carBox, px: window.__OT.GameState.playerScreenX }));
      expect(r.x).toBeGreaterThan(car.px);
      const box = { x0: r.x - r.s / 2, x1: r.x + r.s / 2, y0: r.y - r.s * 0.275, y1: r.y + r.s * 0.275 };
      expect(box.y0, 'lower half of the road, far from the HUD strip').toBeGreaterThan(r.rh * 0.5);
      expect(box.x1 <= car.x0 || box.x0 >= car.x1 || box.y1 <= car.y0 || box.y0 >= car.y1, 'clear of the car').toBe(true);
      // Touch pads on the buffer (the same conservative mapping as src/popups.js padBoxes).
      const pads = await page.evaluate(([rw, rh]) => {
        const p = window.__OT.GameState.touchPads, out = [];
        if (!p || !p.n) return out;
        const F = 1.115, kx = rw / p.vw, ky = rh / p.vh, cx = rw * (1 - 1 / F) * 0.5, cy = rh * (1 - 1 / F) * 0.46;
        for (let i = 0; i < p.n * 4; i += 4) {
          out.push([Math.min(p.r[i] * kx, cx + p.r[i] * kx / F), Math.min(p.r[i + 1] * ky, cy + p.r[i + 1] * ky / F),
            Math.max(p.r[i + 2] * kx, cx + p.r[i + 2] * kx / F), Math.max(p.r[i + 3] * ky, cy + p.r[i + 3] * ky / F)]);
        }
        return out;
      }, [r.rw, r.rh]);
      if (vp.touch) expect(pads.length, 'the touch kit is on screen').toBeGreaterThan(0);
      for (const b of pads) expect(box.x1 <= b[0] || box.x0 >= b[2] || box.y1 <= b[1] || box.y0 >= b[3], `clear of pad ${b}`).toBe(true);
      await page.screenshot({ path: `test-results/rear-threat-${vp.width}.png` });

      // Nearer = bigger.
      await hold(page, 200, 0.48, 80);
      await expect.poll(async () => (await rear(page)).s).toBeGreaterThan(r.s);

      // Left lane: the chevron moves left of the car.
      await hold(page, 800, -0.48, 80);
      await expect.poll(async () => { const q = await rear(page); return q.n === 1 && q.x < car.px; }).toBe(true);

      // Your own lane: on your line (under the car if there is room, else over its roof), never beside it.
      await hold(page, 600, 0, 80);
      await expect.poll(async () => { const q = await rear(page); return q.n === 1 && Math.abs(q.x - car.px) < 2; }).toBe(true);
      const own = await rear(page);
      const cb = await page.evaluate(() => ({ ...window.__OT.GameState.carBox }));
      expect(own.y + own.s * 0.275 <= cb.y0 || own.y - own.s * 0.275 >= cb.y1, 'clear of the car, above or below').toBe(true);

      // Level with you: gone. Falling back (slower than you): gone, in every frame sampled.
      await hold(page, -150, 0.48, 80);
      await expect.poll(async () => (await rear(page)).n).toBe(0);
      expect(await drawnOver(page)).toBe(0);
      await hold(page, 800, 0.48, 20, 200); // you at 200 mph: no rival keeps up
      await expect.poll(async () => (await rear(page)).n).toBe(0);
      expect(await drawnOver(page)).toBe(0);

      // Closing again, then a pause: no chevron is drawn while paused.
      await hold(page, 800, 0.48, 80);
      await expect.poll(async () => (await rear(page)).n).toBe(1);
      await page.evaluate(() => { window.__OT.GameState.status = 'PAUSED'; });
      await nextFrames(page, 2);
      const f0 = (await rear(page)).frames;
      await nextFrames(page, 10);
      expect((await rear(page)).frames).toBe(f0);
      await page.evaluate(() => { window.__OT.GameState.status = 'PLAYING'; });
      await release(page);
      expect(problems).toEqual([]);
    });
  });
}

test('none during the lineup and lights', async ({ page }) => {
  const problems = watchPage(page);
  await race(page, '&intro'); // the real start: lineup, then 3-2-1-GO
  expect(await page.evaluate(() => window.__OT.GameState.racePhase)).toBe('START');
  await hold(page, 600, 0.48, 80);
  // The race step doesn't step traffic on the grid, so fake a fresh snapshot with a closing rival:
  // only the RACING rule can keep the chevron off now.
  await page.evaluate(() => {
    const g = window.__OT.GameState, t = window.__OT.traffic();
    window.__fresh = setInterval(() => {
      const me = g.proxMe;
      me.cars = t.racers; me.z = g.trackPos + 1250; me.vz = 5000; me.halfL = 105; me.now = g.raceTime;
    }, 5);
  });
  // Sample ~1 s of frames while the grid waits: nothing is drawn.
  const seen = await page.evaluate(() => new Promise((done) => {
    let drawn = 0, frames = 0;
    (function tick() {
      if (window.__OT.GameState.racePhase !== 'START' || frames >= 60) { done({ drawn, frames }); return; }
      frames++;
      drawn += window.__OT.pickupArt().rear.n;
      requestAnimationFrame(tick);
    })();
  }));
  expect(seen.frames).toBeGreaterThanOrEqual(30);
  expect(seen.drawn).toBe(0);
  await page.evaluate(() => clearInterval(window.__fresh));
  // Positive control: past the lights, the same hold draws it.
  await page.locator('#rcSkip').click();
  await racing(page);
  await expect.poll(async () => (await rear(page)).n, { timeout: 15000 }).toBe(1);
  await release(page);
  expect(problems).toEqual([]);
});

test('reduced motion: the chevron holds still; otherwise it pulses', async ({ page }) => {
  const sample = () => page.evaluate(() => new Promise((done) => {
    const a = [];
    (function tick() {
      const r = window.__OT.pickupArt().rear;
      if (r.n) a.push(r.a);
      if (a.length >= 40) done(a); else requestAnimationFrame(tick);
    })();
  }));
  await race(page);
  await racing(page);
  await hold(page, 800, 0.48, 80);
  const moving = await sample();
  expect(Math.max(...moving) - Math.min(...moving)).toBeGreaterThan(0.05);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await race(page);
  await racing(page);
  expect(await page.evaluate(() => window.__OT.GameState.reducedMotion)).toBe(true);
  await hold(page, 800, 0.48, 80);
  const still = await sample();
  expect(new Set(still)).toEqual(new Set([1]));
  await release(page);
});
