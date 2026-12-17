// Ticket 0364: on a short landscape phone the fork cards sat in a fixed band mid-screen, right on
// the car's roof (844x390: cards y 201-229, car from y 192). On views <= 430 px tall they now take
// the message lane under the HUD (src/layout.js overlaySlots). The car is parked along the whole
// fork (traffic parked away), leaning each way in turn, and every frame with the cards up is checked against
// GameState.carBox (the car as drawn, CSS px on a full-window canvas) and the HUD blocks.
import { test, expect } from '@playwright/test';
import { APP, watchPage, HUD_PANELS } from './helpers.js';

const SAVE = 'outatime_cruisn_88_save_v2';

async function onFork(browser, vp, touch) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  const problems = watchPage(page);
  await page.addInitScript((k) => localStorage.setItem(k, JSON.stringify({ controls: { coachSeen: true } })), SAVE);
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT);
  await page.evaluate(() => window.__OT.startRace({ mode: 'INFINITE' }));
  await page.waitForFunction(() => window.__OT.GameState.status === 'PLAYING', null, { timeout: 20000 });
  return { ctx, page, problems };
}

for (const vp of [{ width: 844, height: 390 }, { width: 667, height: 375 }, { width: 740, height: 360 }]) {
  test(`the fork cards stay clear of the car and the HUD at ${vp.width}x${vp.height}`, async ({ browser }) => {
    const { ctx, page, problems } = await onFork(browser, vp, true);
    await page.evaluate((panels) => {
      const g = window.__OT.GameState, T = window.__OT.track(), lt = window.__OT.traffic();
      const segs = T.liveSegments().filter((s) => s.trackType === 'SPLIT_FORK');
      const first = segs[0].p1.world.z, last = segs[segs.length - 1].p1.world.z;
      const out = window.__fkSamples = [], beats = window.__fkBeat = [];
      const box = (el) => { const r = el && el.getBoundingClientRect(); return r && r.width > 0 && r.height > 0 ? r : null; };
      const meet = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      let frame = 0;
      // The camera trails the car by ~1250: walk the car from the fork's first segment to its last.
      const zAt = (f) => first - 1250 + (last - first) * Math.min(1, f / 90);
      window.__fkHold = setInterval(() => {
        g.invulnTimer = 30; g.hp = g.maxHp; g.speed = 0; g.autoGas = false; g.playerVX = 0;
        g.trackPos = zAt(frame); g.playerX = Math.floor(frame / 15) % 2 ? 0.3 : -0.3;
        // Every car and racer parked far up the road: a side hit rolls the body ~1 rad (a box the
        // height of the screen), which no slot can clear and is not what this test is about.
        for (const c of lt.traffic) c.worldZ = g.trackPos + 90000;
        for (const c of lt.racers) c.worldZ = g.trackPos + 90000;
      }, 5);
      (function f() {
        if (window.__fkStop) return;
        frame++;
        const up = !document.getElementById('forkChoiceBanner').classList.contains('hidden');
        if (up && g.status === 'PLAYING') beats.push({ beat: g.resumeBeat, vis: getComputedStyle(document.getElementById('forkChoiceBanner')).visibility });
        if (up && !g.resumeBeat) {
          const c = g.carBox, car = { left: c.x0, top: c.y0, right: c.x1, bottom: c.y1 };
          const hits = [], drawn = car.bottom > car.top;
          for (const id of ['forkLeftCard', 'forkRightCard']) {
            const r = box(document.getElementById(id));
            if (!r) { hits.push(`${id} not laid out`); continue; }
            if (drawn && meet(r, car)) hits.push(`${id} ${Math.round(r.top)}-${Math.round(r.bottom)} on car ${Math.round(car.top)}-${Math.round(car.bottom)} (frame ${frame}, roll ${(g.chassisRoll || 0).toFixed(2)})`);
            for (const p of panels) { const q = box(document.querySelector(p)); if (q && meet(r, q)) hits.push(`${id} on ${p}`); }
            if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) hits.push(`${id} off screen`);
          }
          out.push({ frame, lean: g.forkCue, drawn, hits });
        }
        requestAnimationFrame(f);
      })();
    }, HUD_PANELS);
    await page.waitForFunction(() => window.__fkSamples.length >= 100, null, { timeout: 20000 });
    if (vp.width === 844) {
      // The resume beat's 3, 2, 1 owns the lane the cards now share: they step aside while it counts.
      await page.keyboard.press('KeyP');
      await page.waitForFunction(() => window.__OT.GameState.status === 'PAUSED');
      await page.waitForTimeout(300);
      await page.keyboard.press('KeyP');
      await page.waitForFunction(() => window.__OT.GameState.status === 'PLAYING', null, { timeout: 10000 });
      await page.waitForFunction(() => window.__fkBeat.some((x) => x.beat) && !window.__OT.GameState.resumeBeat, null, { timeout: 10000 });
      await page.waitForFunction((n) => window.__fkBeat.length > n + 3, await page.evaluate(() => window.__fkBeat.length));
      const beat = await page.evaluate(() => window.__fkBeat);
      expect(beat.filter((x) => x.beat && x.vis !== 'hidden'), 'cards shown during the 3, 2, 1').toEqual([]);
      expect(beat.at(-1).vis, 'cards back after the beat').toBe('visible');
    }
    const s = await page.evaluate(() => { clearInterval(window.__fkHold); window.__fkStop = true; return window.__fkSamples; });
    expect(s.filter((x) => x.drawn).length, 'frames with the car drawn').toBeGreaterThan(80);
    expect(new Set(s.map((x) => x.lean)), 'sampled leaning both ways').toEqual(new Set(['LEFT', 'RIGHT']));
    expect(s.flatMap((x) => x.hits), 'cards over the car, the HUD or off screen').toEqual([]);
    expect(problems).toEqual([]);
    await ctx.close();
  });
}

// Portrait phones and desktops keep the slot they had: below the message and telemetry lanes
// (src/layout.js overlaySlots; the unit test pins the numbers), not on the message lane.
for (const [vp, touch] of [[{ width: 390, height: 844 }, true], [{ width: 1280, height: 720 }, false]]) {
  test(`the fork slot is unchanged at ${vp.width}x${vp.height}`, async ({ browser }) => {
    const { ctx, page, problems } = await onFork(browser, vp, touch);
    const [msg, tele, fork] = await page.evaluate(() => ['--slot-message', '--slot-telemetry', '--slot-fork']
      .map((v) => parseFloat(document.documentElement.style.getPropertyValue(v))));
    expect(msg).toBeGreaterThan(0);
    expect(fork, '--slot-fork below the telemetry lane').toBeGreaterThanOrEqual(tele);
    expect(tele).toBe(msg + 64);
    expect(problems).toEqual([]);
    await ctx.close();
  });
}
