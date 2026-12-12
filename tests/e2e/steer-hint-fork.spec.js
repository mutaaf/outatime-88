// Ticket 0348: the first-run steer prompt (#steerHint) never shares the screen with the fork
// cards. 0347 made the announcer yield to the cards; the prompt was a third channel, and at
// 320x480 it sat on the left card's label. Now it steps aside while the cards are up
// (src/onboarding.js steerHintOn). The car is parked on a fork while the prompt is due and every
// frame is sampled. The prompt is only due 0.7-9 s of wall clock after GO (onboarding.js), so only
// card frames inside that window count: a starved runner fails loudly instead of passing vacuously.
import { test, expect } from '@playwright/test';
import { APP, watchPage, racing } from './helpers.js';

const SAVE = 'outatime_cruisn_88_save_v2';

for (const vp of [{ width: 320, height: 480 }, { width: 390, height: 844 }, { width: 1280, height: 720 }]) {
  test(`the steer prompt steps aside for the fork cards at ${vp.width}x${vp.height}`, async ({ browser }) => {
    const touch = vp.width < 600;
    const ctx = await browser.newContext({ viewport: vp, hasTouch: touch, isMobile: touch });
    const page = await ctx.newPage();
    const problems = watchPage(page);
    // A new player (the prompt shows), with the touch thumb guide already seen (it hides the prompt).
    await page.addInitScript((k) => localStorage.setItem(k, JSON.stringify({ controls: { coachSeen: true } })), SAVE);
    await page.goto(`${APP}?debug`);
    await page.waitForFunction(() => window.__OT);
    if (touch) await page.locator('#btnStartRace').tap(); else await page.locator('#btnStartRace').click();
    await racing(page);
    await page.evaluate(() => {
      const out = window.__shSamples = [];
      const hint = document.getElementById('steerHint');
      const ids = ['forkChoiceBanner', 'forkLeftCard', 'forkRightCard'];
      const box = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? r : null; };
      (function f() {
        if (window.__shStop) return;
        const fork = !document.getElementById('forkChoiceBanner').classList.contains('hidden');
        const hr = !hint.classList.contains('hidden') && getComputedStyle(hint).visibility === 'visible' && box(hint);
        let hit = null;
        if (fork && hr) {
          for (const id of ids) {
            const r = box(document.getElementById(id));
            if (r && r.left < hr.right && hr.left < r.right && r.top < hr.bottom && hr.top < r.bottom) hit = id;
          }
        }
        out.push({ t: window.__OT.GameState.raceTime, w: performance.now(), fork, hint: !!hr, hit });
        requestAnimationFrame(f);
      })();
    });
    // The prompt is up on the open road first: the rule never removes it.
    await page.waitForFunction(() => window.__shSamples.some((x) => x.hint && !x.fork), null, { timeout: 15000 });
    // Park the car on a fork (no steering input, so the prompt stays due).
    const onAt = await page.evaluate(() => {
      const g = window.__OT.GameState, T = window.__OT.track();
      const seg = T.liveSegments().find((s) => s.trackType === 'SPLIT_FORK');
      const z = seg.p1.world.z + (seg.p2.world.z - seg.p1.world.z) * 4 - 1250;
      window.__shHold = setInterval(() => {
        g.invulnTimer = 30; g.hp = g.maxHp; g.speed = 0; g.autoGas = false;
        g.trackPos = z; g.playerX = -0.3; g.playerVX = 0;
      }, 5);
      return g.raceTime;
    });
    await page.waitForFunction(() => !document.getElementById('forkChoiceBanner').classList.contains('hidden'));
    await page.waitForFunction((t) => window.__OT.GameState.raceTime > t + 1, onAt, { timeout: 20000 });
    const s = await page.evaluate(() => { clearInterval(window.__shHold); window.__shStop = true; return window.__shSamples; });
    // Frames with the cards up while the prompt was still due (it first shows ~0.7 s into its 9 s window).
    const h0 = s.find((x) => x.hint).w;
    expect(s.filter((x) => x.fork && x.w < h0 + 8000).length, 'the cards were up while the prompt was due').toBeGreaterThan(10);
    expect(s.filter((x) => x.fork && x.hint), 'prompt shown with the fork cards up').toEqual([]);
    expect(problems).toEqual([]);
    await ctx.close();
  });
}
