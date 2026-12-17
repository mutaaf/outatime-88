// Ticket 0363: on a landscape phone a near-miss chain plate plus a coin plate (no crash line) also
// reached the announcer's slot, so a banner sat on top of them in the middle of the road. 0354's hold
// now counts any plate there (viewport <= 430 px tall): a priority-1 banner is held while they are up and comes
// back, still fresh, when they fade. 1280x720 and 390x844 are covered by crash-line-banner.spec.js.
// Every frame is sampled: the banner's rect while painted, each plate's band at every FOV crop.
import { test, expect } from '@playwright/test';
import { APP, watchPage, racing } from './helpers.js';

for (const vp of [{ width: 844, height: 390 }, { width: 740, height: 360 }]) {
  test(`a banner holds for a chain and a coin plate at ${vp.width}x${vp.height}`, async ({ browser }, info) => {
    const ctx = await browser.newContext({ viewport: vp, reducedMotion: 'no-preference', hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const problems = watchPage(page);
    await page.goto(`${APP}?debug`);
    await page.locator('#btnStartRace').click();
    await racing(page);
    await page.waitForFunction(() => !!window.__OT.pickupArt());
    // Only the two plates under test: the car is held still and every car and racer is parked far away.
    await page.evaluate(() => {
      const g = window.__OT.GameState, t = window.__OT.traffic();
      window.__lpHold = setInterval(() => {
        g.invulnTimer = 30; g.hp = g.maxHp; g.speed = 0; g.autoGas = false;
        for (const c of t.traffic) c.worldZ = g.trackPos + 90000;
        for (const c of t.racers) c.worldZ = g.trackPos + 90000;
      }, 20);
    });
    await page.evaluate(() => {
      const out = window.__lpSamples = [];
      const main = document.getElementById('announcerMain'), text = document.getElementById('announcerText');
      const cvEl = document.getElementById('gameCanvas');
      (function f() {
        if (window.__lpStop) return;
        try {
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
          const sw = window.__OT.GameState.hitShockwaves;
          out.push({ L: sw.map((e) => e.label + (e.hit ? '!' : '')).join(' | '), ann: r && { x0: r.left, x1: r.right, y0: r.top, y1: r.bottom }, text: text.textContent, plates });
        } catch (e) { out.push({ err: String(e) }); window.__lpStop = true; return; }
        requestAnimationFrame(f);
      })();
    });
    // The sampler runs first, so little wall clock passes between the call going up and the hold (a
    // call is stale after 2.5 s unheld), and a long duration: a starved runner can't expire it.
    await page.evaluate(() => window.__OT.announce("⬆ YOU'RE 4TH!", 'KEEP PUSHING', 30000, 1));
    await page.waitForFunction(() => parseFloat(getComputedStyle(document.getElementById('announcerMain')).opacity) > 0.9);
    // A near-miss chain plate and a coin plate, up for 1.2 s of race time; neither is a crash line.
    const t0 = await page.evaluate(() => {
      const g = window.__OT.GameState;
      g.hitShockwaves.push({ x: 0, y: -20, radius: 15, maxRadius: 145, color: '#00f0ff', label: '⚡ NEAR MISS x3 +300', chain: true, total: 300, combo: 3, streak: 3, merged: false, life: 1.2, maxLife: 1.2 });
      g.hitShockwaves.push({ x: 0, y: -20, radius: 15, maxRadius: 145, color: '#fde047', label: '🪙 +100', life: 1.2, maxLife: 1.2 });
      return g.raceTime;
    });
    await page.waitForFunction((t) => window.__OT.GameState.raceTime > t + 0.5, t0, { timeout: 20000 });
    await page.screenshot({ path: info.outputPath(`landscape-plates-${vp.width}x${vp.height}.png`) });
    // The plates are gone: the held call is back, not dropped as stale.
    await page.waitForFunction(() => {
      const s = window.__lpSamples, x = s[s.length - 1];
      return x.err || (x.plates.length === 0 && x.ann && x.text.includes('4TH'));
    }, null, { timeout: 20000 });
    const s = await page.evaluate(() => { window.__lpStop = true; clearInterval(window.__lpHold); return window.__lpSamples; });
    expect(s.filter((x) => x.err).map((x) => x.err)).toEqual([]);
    const near = (a, b) => a.x0 < b.x1 + 4 && b.x0 < a.x1 + 4 && a.y0 < b.y1 + 4 && b.y0 < a.y1 + 4;
    const withPlates = s.filter((x) => x.plates.length >= 2);
    expect(withPlates.length, 'the chain and coin plates were drawn').toBeGreaterThan(10);
    expect(s.filter((x) => x.plates.length && (x.L.includes('!') || !x.L.includes('NEAR MISS'))).map((x) => x.L), 'only the two plates, no crash line').toEqual([]);
    expect(s.filter((x) => x.ann && x.plates.some((p) => near(x.ann, p))).map((x) => [x.text, x.ann, x.plates])).toEqual([]);
    expect(withPlates.filter((x) => !x.ann).length, 'the banner held for the plates').toBeGreaterThan(5);
    expect(problems).toEqual([]);
    await ctx.close();
  });
}
