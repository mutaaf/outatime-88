// Ticket 0354: on a landscape phone the crash line (and the pill stacked with it) reached the
// announcer's slot, so "YOU'RE 4TH!" sat on top of "BLOCKED! HOLD DRIFT…". Now the banner holds
// while a crash line would reach it and comes back, still fresh, when the plate goes; where they
// are already clear (desktop, portrait phone) nothing changes. Every frame is sampled: the banner's
// rect while it is painted, and each plate's band on screen at every FOV crop the blit can use.
import { test, expect } from '@playwright/test';
import { APP, watchPage, racing } from './helpers.js';

const CRASH = '💥 BLOCKED! HOLD DRIFT TO SLIDE UNDER!';

// hold: the plates reach the banner's slot there (it must hold) / they are clear (it must stay up) /
// null: either, as long as the two never meet (932x430 is just clear of it today).
for (const vp of [{ width: 844, height: 390, hold: true }, { width: 932, height: 430, hold: null }, { width: 1280, height: 720, hold: false }, { width: 390, height: 844, hold: false }]) {
  test(`the crash line never shares the screen with a banner at ${vp.width}x${vp.height}`, async ({ browser }, info) => {
    const touch = vp.width < 1000;
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, reducedMotion: 'no-preference', hasTouch: touch, isMobile: touch });
    const page = await ctx.newPage();
    const problems = watchPage(page);
    await page.goto(`${APP}?debug`);
    await page.locator('#btnStartRace').click();
    await racing(page);
    await page.waitForFunction(() => !!window.__OT.pickupArt());
    // Only these two plates in the lane: the car is held still (no coins, near misses or crashes
    // of its own) and every car and racer is parked far up the road.
    await page.evaluate(() => {
      const g = window.__OT.GameState, t = window.__OT.traffic();
      window.__clHold = setInterval(() => {
        g.invulnTimer = 30; g.hp = g.maxHp; g.speed = 0; g.autoGas = false;
        for (const c of t.traffic) c.worldZ = g.trackPos + 90000;
        for (const c of t.racers) c.worldZ = g.trackPos + 90000;
      }, 20);
    });
    // The position call goes up first (long wall-clock duration: a starved runner can't expire it).
    await page.evaluate(() => window.__OT.announce("⬆ YOU'RE 4TH!", 'KEEP PUSHING', 30000, 1));
    await page.waitForFunction(() => parseFloat(getComputedStyle(document.getElementById('announcerMain')).opacity) > 0.9);
    await page.evaluate(() => {
      const out = window.__clSamples = [];
      const main = document.getElementById('announcerMain'), text = document.getElementById('announcerText');
      const cvEl = document.getElementById('gameCanvas');
      (function f() {
        if (window.__clStop) return;
        const st = window.__OT.pickupArt(), cv = cvEl.getBoundingClientRect(), plates = [];
        for (let k = 0; k < st.labels; k++) {
          const o = k * 7, y0 = st.slots[o + 1], y1 = y0 + st.slots[o + 3], x0 = st.slots[o], x1 = x0 + st.slots[o + 2];
          // Where the blit puts it: no crop up to the deepest FOV crop (1.115, src/popups.js LABEL.fovMax).
          const at = (v, n, F, c) => (v - n * (1 - 1 / F) * c) * F;
          plates.push({
            x0: cv.left + Math.min(at(x0, st.rw, 1, 0.5), at(x0, st.rw, 1.115, 0.5)) * cv.width / st.rw,
            x1: cv.left + Math.max(at(x1, st.rw, 1, 0.5), at(x1, st.rw, 1.115, 0.5)) * cv.width / st.rw,
            y0: cv.top + Math.min(at(y0, st.rh, 1, 0.46), at(y0, st.rh, 1.115, 0.46)) * cv.height / st.rh,
            y1: cv.top + Math.max(at(y1, st.rh, 1, 0.46), at(y1, st.rh, 1.115, 0.46)) * cv.height / st.rh,
          });
        }
        const painted = parseFloat(getComputedStyle(main).opacity) > 0.02;
        const r = painted ? main.getBoundingClientRect() : null;
        out.push({ L: window.__OT.GameState.hitShockwaves.map((e) => e.label).join(' | '), ann: r && { x0: r.left, x1: r.right, y0: r.top, y1: r.bottom }, text: text.textContent, plates });
        requestAnimationFrame(f);
      })();
    });
    // The crash line and the HP FULL pill, up for 1.5 s of race time.
    const t0 = await page.evaluate((label) => {
      const g = window.__OT.GameState;
      g.hitShockwaves.push({ x: 0, y: -20, radius: 15, maxRadius: 145, color: '#ff5500', label, hit: true, life: 1.5, maxLife: 1.5 });
      window.__OT.pickup('REPAIR_WRENCH');
      for (const e of g.hitShockwaves) if (e.label && !e.hit) { e.life = e.maxLife = 1.5; }
      return g.raceTime;
    }, CRASH);
    await page.waitForFunction((t) => window.__OT.GameState.raceTime > t + 0.7, t0, { timeout: 20000 });
    await page.screenshot({ path: info.outputPath(`crash-line-banner-${vp.width}x${vp.height}.png`) });
    await page.waitForFunction((t) => window.__OT.GameState.raceTime > t + 1.7, t0, { timeout: 20000 });
    // The plates are gone: the held call is back, not dropped as stale.
    await page.waitForFunction(() => {
      const s = window.__clSamples, x = s[s.length - 1];
      return x.plates.length === 0 && x.ann && x.text.includes('4TH');
    }, null, { timeout: 10000 });
    const s = await page.evaluate(() => { window.__clStop = true; clearInterval(window.__clHold); return window.__clSamples; });
    const near = (a, b) => a.x0 < b.x1 + 4 && b.x0 < a.x1 + 4 && a.y0 < b.y1 + 4 && b.y0 < a.y1 + 4;
    const withPlates = s.filter((x) => x.plates.length >= 2);
    expect(withPlates.length, 'the crash line and the pill were drawn').toBeGreaterThan(10);
    expect(s.filter((x) => x.plates.length && !x.L.includes('BLOCKED')).map((x) => x.L), 'only the crash line and the pill').toEqual([]);
    expect(s.filter((x) => x.ann && x.plates.some((p) => near(x.ann, p))).map((x) => [x.text, x.ann, x.plates])).toEqual([]);
    if (vp.hold) expect(withPlates.filter((x) => !x.ann).length, 'the banner held for the crash line').toBeGreaterThan(5);
    else if (vp.hold === false) expect(withPlates.filter((x) => !x.ann).length, 'already clear: the banner stays up').toBe(0);
    expect(problems).toEqual([]);
    await ctx.close();
  });
}
