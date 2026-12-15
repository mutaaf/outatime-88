// Ticket 0337: the roomy desktop title needs 600 px of height and the compact one took over only at
// 520, so a 521-599 px tall window (a laptop with a download bar, a split screen) got the full-size
// stack and the corner icons fell off the bottom edge. Sweep the height and check the whole menu
// stays on screen, with and without the offline pill (its biggest form, the 44 px NEW VERSION button).
import { test, expect } from '@playwright/test';
import { APP, watchPage, nextFrames } from './helpers.js';

const ICONS = ['#btnOpenEvents', '#btnOpenLeaderboard', '#btnOpenGarageFromTitle', '#btnMuteStartModal', '#btnOpenSettings'];
const HEIGHTS = Array.from({ length: 29 }, (_, i) => 480 + i * 10); // 480 … 760

const measure = (page) => page.evaluate((ids) => {
  const box = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const pill = document.getElementById('offlinePill');
  const hooks = document.getElementById('homeHooks');
  return {
    vw: innerWidth, vh: innerHeight,
    icons: ids.map((s) => ({ s, ...box(document.querySelector(s)) })),
    play: box(document.getElementById('btnStartRace')),
    row: box(document.querySelector('.title-icons')),
    hooks: hooks && hooks.childElementCount ? box(hooks) : null,
    pill: pill.classList.contains('hidden') ? null : box(pill),
  };
}, ICONS);

const overlaps = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

// Fresh profile (the first-visit pitch), a returning player (the taller hook cards) and a friend's
// challenge banner above PLAY: the stack each one draws.
const RETURNING_SAVE = { onboarded: true, bestScore: 42000, fluxCoins: 600, endless: { bestDistance: 3880, bestTier: 2, runs: 6 } };
const CASES = [];
for (const width of [1280, 1024]) for (const who of ['first visit', 'returning', 'challenge']) CASES.push({ width, who });

for (const { width, who } of CASES) {
  test(`the title's corner menu stays on screen at ${width} wide from 480 to 760 px tall (${who}, 0337)`, async ({ page }) => {
    test.slow();
    const problems = watchPage(page);
    await page.setViewportSize({ width, height: 720 });
    if (who !== 'first visit') await page.addInitScript((s) => localStorage.setItem('outatime_cruisn_88_save_v2', s), JSON.stringify(RETURNING_SAVE));
    await page.goto(`${APP}?debug&view=2d`);
    // home.js is lazy: wait for it to draw the pitch or the cards, or the sweep measures a shorter stack.
    await page.waitForFunction(() => window.__OT && window.__OT.home());
    await expect(page.locator(who === 'first visit' ? '.home-pitch li' : '#homeHooks .home-hook').first()).toBeVisible();
    if (who === 'challenge') await page.evaluate(() => { document.getElementById('challengeText').textContent = 'BEAT ACE · 1:23.4'; document.getElementById('challengeTrack').textContent = 'NEON STRIP'; document.getElementById('challengeBanner').classList.remove('hidden'); });
    await expect(page.locator('#btnOpenSettings')).toBeVisible();
    for (const pillForm of ['none', 'update']) {
      // The service worker is blocked in tests, so dress the pill the way main's offline hook does (src/offline.js).
      await page.evaluate((form) => {
        const p = document.getElementById('offlinePill');
        p.textContent = form === 'none' ? '' : '🔄 NEW VERSION — TAP TO RELOAD';
        p.classList.toggle('hidden', form === 'none');
        p.classList.toggle('is-update', form === 'update');
      }, pillForm);
      for (const height of HEIGHTS) {
        await page.setViewportSize({ width, height });
        await nextFrames(page, 2);
        const m = await measure(page);
        const at = `${width}x${height}, ${who}, pill ${pillForm}`;
        for (const i of ICONS.map((s) => m.icons.find((x) => x.s === s))) {
          expect(i.h, `${i.s} rendered at ${at}`).toBeGreaterThan(0);
          expect(i.t, `${i.s} top at ${at}`).toBeGreaterThanOrEqual(0);
          expect(i.l, `${i.s} left at ${at}`).toBeGreaterThanOrEqual(0);
          expect(i.r, `${i.s} right at ${at}`).toBeLessThanOrEqual(m.vw);
          expect(i.b, `${i.s} bottom at ${at}`).toBeLessThanOrEqual(m.vh);
          if (m.pill) expect(overlaps(m.pill, i), `offline pill over ${i.s} at ${at}`).toBe(false);
        }
        expect(m.play.b, `PLAY clear of the corner row at ${at}`).toBeLessThanOrEqual(m.row.t);
        if (m.hooks) expect(m.hooks.b, `hook cards clear of the corner row at ${at}`).toBeLessThanOrEqual(m.row.t + 1);
        if (m.pill) expect(m.pill.b, `offline pill on screen at ${at}`).toBeLessThanOrEqual(m.vh);
      }
    }
    expect(problems).toEqual([]);
  });
}

// Ticket 0352: the same sweep for phones held upright. At 320 wide the wordmark and the pitch wrap,
// so the corner row sat below the bottom edge up to ~565 px tall (and a returning player's two hook
// cards pushed it 5-33 px off at 340-430 x 440-480). One page per stack, the viewport resized per step.
const PHONE_WIDTHS = [320, 360, 390, 430];
const PHONE_HEIGHTS = Array.from({ length: 14 }, (_, i) => 440 + i * 20); // 440 … 700
test.describe('portrait phones', () => {
  test.use({ hasTouch: true, isMobile: true });
  for (const who of ['first visit', 'returning', 'challenge']) {
    test(`the title's corner menu and PLAY stay on screen at 320-430 wide from 440 to 700 px tall (${who}, 0352)`, async ({ page }) => {
      test.slow();
      const problems = watchPage(page);
      await page.setViewportSize({ width: 360, height: 640 });
      if (who !== 'first visit') await page.addInitScript((s) => localStorage.setItem('outatime_cruisn_88_save_v2', s), JSON.stringify(RETURNING_SAVE));
      await page.goto(`${APP}?debug&view=2d`);
      await page.waitForFunction(() => window.__OT && window.__OT.home());
      await expect(page.locator(who === 'first visit' ? '.home-pitch li' : '#homeHooks .home-hook').first()).toBeAttached();
      if (who === 'challenge') await page.evaluate(() => { document.getElementById('challengeText').textContent = 'BEAT ACE · 1:23.4'; document.getElementById('challengeTrack').textContent = 'NEON STRIP'; document.getElementById('challengeBanner').classList.remove('hidden'); });
      for (const pillForm of ['ready', 'update']) {
        await page.evaluate((form) => {
          const p = document.getElementById('offlinePill');
          p.textContent = form === 'ready' ? '✈️ READY FOR OFFLINE' : '🔄 NEW VERSION — TAP TO RELOAD';
          p.classList.remove('hidden');
          p.classList.toggle('is-update', form === 'update');
        }, pillForm);
        for (const width of PHONE_WIDTHS) for (const height of PHONE_HEIGHTS) {
          await page.setViewportSize({ width, height });
          await nextFrames(page, 2);
          const m = await measure(page);
          const at = `${width}x${height}, ${who}, pill ${pillForm}`;
          for (const i of ICONS.map((s) => m.icons.find((x) => x.s === s))) {
            expect(i.h, `${i.s} rendered at ${at}`).toBeGreaterThan(0);
            expect(i.t, `${i.s} top at ${at}`).toBeGreaterThanOrEqual(0);
            expect(i.l, `${i.s} left at ${at}`).toBeGreaterThanOrEqual(0);
            expect(i.r, `${i.s} right at ${at}`).toBeLessThanOrEqual(m.vw);
            expect(i.b, `${i.s} bottom at ${at}`).toBeLessThanOrEqual(m.vh);
            if (m.pill) expect(overlaps(m.pill, i), `offline pill over ${i.s} at ${at}`).toBe(false);
          }
          expect(m.play.t, `PLAY top at ${at}`).toBeGreaterThanOrEqual(0);
          expect(m.play.b, `PLAY clear of the corner row at ${at}`).toBeLessThanOrEqual(m.row.t);
          if (m.hooks) expect(m.hooks.b, `hook cards clear of the corner row at ${at}`).toBeLessThanOrEqual(m.row.t + 1);
          if (m.pill) expect(m.pill.b, `offline pill clear of the corner row at ${at}`).toBeLessThanOrEqual(m.row.t + 1);
          // Nothing sits on top of PLAY, and the title never scrolls sideways.
          const hit = await page.evaluate(() => { const r = document.getElementById('btnStartRace').getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && !!e.closest('#btnStartRace'); });
          expect(hit, `PLAY uncovered at ${at}`).toBe(true);
          expect(await page.evaluate(() => document.documentElement.scrollWidth), `no sideways scroll at ${at}`).toBeLessThanOrEqual(width);
        }
      }
      expect(problems).toEqual([]);
    });
  }
});
