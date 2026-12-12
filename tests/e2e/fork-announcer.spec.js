// The fork cards and an announcer banner are never on screen together (ticket 0347). 0249 only
// held the nemesis intro back at the moment it fired; a banner already up when the cards came
// (the time warp, a position call) or one pushed while they were up still drew over them. Now the
// announcer yields to the cards: what was showing hides at once and comes back, with its time
// left, when they go. Every frame is sampled while the car is moved onto a fork and off again.
import { test, expect } from '@playwright/test';
import { APP, watchPage, racing } from './helpers.js';

for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`the fork cards never share the screen with a banner at ${vp.width}x${vp.height}`, async ({ browser }) => {
    const touch = vp.width < 600;
    // The phone runs with full motion, so the 300 ms banner fade is live and must not reach the cards.
    const ctx = await browser.newContext({ viewport: vp, reducedMotion: touch ? 'no-preference' : 'reduce', hasTouch: touch, isMobile: touch });
    const page = await ctx.newPage();
    const problems = watchPage(page);
    await page.goto(`${APP}?debug`);
    await page.locator('#btnStartRace').click();
    await racing(page);
    // Sample every frame: cards up, banner painted at all (computed opacity, so a fade counts), its text.
    await page.evaluate(() => {
      const out = window.__fkSamples = [];
      const main = document.getElementById('announcerMain'), text = document.getElementById('announcerText');
      const banner = document.getElementById('forkChoiceBanner');
      (function f() {
        if (window.__fkStop) return;
        out.push({
          t: window.__OT.GameState.raceTime,
          fork: !banner.classList.contains('hidden'),
          ann: parseFloat(getComputedStyle(main).opacity) > 0.02,
          text: text.textContent,
        });
        requestAnimationFrame(f);
      })();
    });
    // A long warp banner (wall-clock time, so long enough for a starved runner) goes up off the fork, then the car is parked on the fork (left lane).
    await page.evaluate(() => window.__OT.announce('88 MPH TIME WARP', '', 30000, 3));
    await page.waitForFunction(() => window.__fkSamples.some((x) => x.ann && x.text.includes('WARP')));
    const onAt = await page.evaluate(() => {
      const g = window.__OT.GameState, T = window.__OT.track();
      const seg = T.liveSegments().find((s) => s.trackType === 'SPLIT_FORK');
      const z = seg.p1.world.z + (seg.p2.world.z - seg.p1.world.z) * 4 - 1250;
      window.__fkHold = setInterval(() => {
        g.invulnTimer = 30; g.hp = g.maxHp; g.speed = 0; g.autoGas = false;
        g.trackPos = z; g.playerX = -0.3; g.playerVX = 0;
      }, 5);
      return g.raceTime;
    });
    await page.waitForFunction(() => !document.getElementById('forkChoiceBanner').classList.contains('hidden'));
    // A call pushed while the cards are up waits too.
    await page.evaluate(() => window.__OT.announce('CONTRACT DONE', '', 900, 1));
    await page.waitForFunction((t) => window.__OT.GameState.raceTime > t + 1.5, onAt, { timeout: 20000 });
    // Off the fork: the cards go and the warp banner comes back.
    await page.evaluate(() => {
      clearInterval(window.__fkHold);
      const g = window.__OT.GameState, T = window.__OT.track();
      const forks = T.liveSegments().filter((s) => s.trackType === 'SPLIT_FORK');
      g.trackPos = forks[forks.length - 1].p2.world.z + 3000; g.playerX = 0;
      g.speed = 70; g.autoGas = true;
    });
    await page.waitForFunction(() => document.getElementById('forkChoiceBanner').classList.contains('hidden'));
    await page.waitForFunction(() => {
      const s = window.__fkSamples, i = s.findIndex((x) => x.fork);
      return i >= 0 && s.slice(i).some((x) => !x.fork && x.ann && x.text.includes('WARP'));
    }, null, { timeout: 10000 });
    const s = await page.evaluate(() => { window.__fkStop = true; return window.__fkSamples; });
    expect(s.filter((x) => x.fork).length, 'the cards were up').toBeGreaterThan(10);
    expect(s.filter((x) => x.fork && x.ann)).toEqual([]); // never both on screen
    expect(problems).toEqual([]);
    await ctx.close();
  });
}
