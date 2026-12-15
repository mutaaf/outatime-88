// Ticket 0352: the title's corner menu (EVENTS, RANKS, GARAGE, SOUND, SETTINGS) on phones held upright.
// At 320 wide the wordmark and the TILT/VIEW chips wrapped, so the corner row sat below the bottom edge
// (body is overflow: hidden, nothing scrolls to it) up to ~565 px tall, and again at 701-739; a returning
// player's hook cards, a friend's challenge or the NEW VERSION pill pushed it 5-156 px off at 340-430 x
// 440-540. The 1280/1024 wide sweep is title-short-desktop.spec.js (0337). Kept in its own small file:
// the CI flake guard repeats every changed spec file 5x inside the frozen 30-minute job.
import { test, expect } from '@playwright/test';
import { APP, watchPage, nextFrames } from './helpers.js';

const ICONS = ['#btnOpenEvents', '#btnOpenLeaderboard', '#btnOpenGarageFromTitle', '#btnMuteStartModal', '#btnOpenSettings'];
const RETURNING_SAVE = { onboarded: true, bestScore: 42000, fluxCoins: 600, endless: { bestDistance: 3880, bestTier: 2, runs: 6 } };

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
    // Nothing sits on top of PLAY.
    playHit: (() => { const r = document.getElementById('btnStartRace').getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && !!e.closest('#btnStartRace'); })(),
    // html/body clip overflow and the title is position: fixed, so scrollWidth can't see a spill: check the stack's own boxes.
    spill: [...document.querySelectorAll('#titleWordmark > *, #btnRacer, #challengeBanner, #btnStartRace, #btnOpenLive, .title-chips > *, #offlinePill, .title-icon')]
      .filter((e) => e.getClientRects().length).map((e) => ({ e: e.id || e.className, r: e.getBoundingClientRect() }))
      .filter(({ r }) => r.width && (r.left < -0.5 || r.right > innerWidth + 0.5)).map(({ e, r }) => `${e} ${Math.round(r.left)}-${Math.round(r.right)}`),
  };
}, ICONS);

const overlaps = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

const PHONE_WIDTHS = [320, 360, 390, 430];
// Up to 760: at 701-739 px tall a 320 px phone lost the compact rules all at once (the wordmark and chips re-wrapped).
const PHONE_HEIGHTS = Array.from({ length: 17 }, (_, i) => 440 + i * 20); // 440 … 760
test.describe('portrait phones', () => {
  test.use({ hasTouch: true, isMobile: true });
  for (const who of ['first visit', 'returning', 'challenge']) {
    test(`the title's corner menu and PLAY stay on screen at 320-430 wide from 440 to 760 px tall (${who}, 0352)`, async ({ page }) => {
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
          expect(m.playHit, `PLAY uncovered at ${at}`).toBe(true);
          expect(m.spill, `nothing spills past the side edges at ${at}`).toEqual([]);
        }
      }
      expect(problems).toEqual([]);
    });
  }
});
