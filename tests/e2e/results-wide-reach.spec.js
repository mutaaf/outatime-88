// Results actions in reach on wide screens (tickets 0338, 0340): the two-column results card at laptop-window
// heights (and at or under 520 px tall) keeps PLAY AGAIN / HOME / RANKS (and NEXT) on screen without a scroll, on the same strip 0291
// gave portrait phones, and the strip never sits on the initials box, POST or the share banner when you
// scroll (or Tab) to them. Endless is the tallest card (goals + power-up shop); Arcade has the finish order.
import { test, expect } from '@playwright/test';
import { APP, watchPage } from './helpers.js';

const KEY = 'outatime_cruisn_88_save_v2';

async function results(page, vp, mode) {
  const { width, height } = vp;
  const problems = watchPage(page);
  await page.setViewportSize({ width, height });
  // No initials yet: the card shows its tallest board (the initials form).
  await page.addInitScript((k) => localStorage.setItem(k, JSON.stringify({ onboarded: true })), KEY);
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT?.startRace);
  await page.evaluate(() => window.__OT.ready());
  await page.evaluate((m) => window.__OT.startRace({ mode: m }), mode);
  await page.waitForTimeout(300); // the field is placed (as layout.spec does), so the finish order has rows
  // A score that unlocks nothing: a car unlock opens its reveal over the card (and takes focus) ~1 s later.
  await page.evaluate(() => { window.__OT.GameState.score = 734210; window.__OT.finishRun(); });
  await expect(page.locator('#gameOverModal')).toBeVisible();
  await expect(page.locator('#initialsForm')).toBeVisible();
  if (mode === 'ARCADE') await expect(page.locator('#endPodium li').first()).toBeVisible();
  else await expect(page.locator('#endShop')).toBeVisible();
  // Worst case: the share banner (shown once its preview is drawn) and NEXT (shown when a level unlocked).
  await page.evaluate((noNext) => {
    document.getElementById('btnShare').classList.remove('hidden');
    document.getElementById('btnNextRace').classList.toggle('hidden', noNext);
  }, !!vp.noNext);
  await page.evaluate(() => document.fonts.ready);
  return problems;
}

const rect = (page, sel) => page.evaluate((s) => {
  const r = document.querySelector(s).getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height };
}, sel);
// Both rects in one evaluate, so a late rank-card fill can't shift layout between the two reads.
const rects = (page, a, b) => page.evaluate(([x, y]) => [x, y].map((s) => {
  const r = document.querySelector(s).getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height };
}), [a, b]);
const settle = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const scrollModal = async (page, to) => {
  await page.evaluate((t) => { const m = document.getElementById('gameOverModal'); m.scrollTop = t === 'end' ? m.scrollHeight : 0; }, to);
  await settle(page);
};
const overlaps = (a, b) => a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5 && a.left < b.right - 0.5 && b.left < a.right - 0.5;

// 0340: laptop windows and landscape phones at or under 520 px tall (the compact two-column card) too.
// At 667x375 (small landscape phone) a four-button row with NEXT is wider than the card, in or out of the strip
// (its own follow-up), so that size is checked without NEXT.
for (const vp of [{ width: 1366, height: 600 }, { width: 1280, height: 720 }, { width: 1024, height: 560 }, { width: 1366, height: 500 }, { width: 932, height: 430 }, { width: 844, height: 390 }, { width: 667, height: 375, noNext: true }]) {
  for (const mode of ['INFINITE', 'ARCADE']) {
    test(`PLAY AGAIN on screen without a scroll at ${vp.width}x${vp.height} (${mode})`, async ({ page }) => {
      const problems = await results(page, vp, mode);
      // Focus is untouched: with no initials yet the card focuses the initials box, as before.
      await expect(page.locator('#initialsInput')).toBeFocused();
      if (mode === 'INFINITE') {
        // The worst case is real: the card scrolls.
        expect(await page.evaluate(() => { const m = document.getElementById('gameOverModal'); return m.scrollHeight - m.clientHeight; })).toBeGreaterThan(0);
      }

      for (const at of ['top', 'end']) {
        await scrollModal(page, at);
        const row = await rect(page, '.end-actions');
        for (const sel of ['#btnPlayAgain', '#btnHomeFromEnd', '#btnOpenLeaderboardFromEnd', ...(vp.noNext ? [] : ['#btnNextRace'])]) {
          const r = await rect(page, sel);
          expect(r.top, `${sel} top, scrolled to ${at}`).toBeGreaterThanOrEqual(0);
          expect(r.bottom, `${sel} bottom, scrolled to ${at}`).toBeLessThanOrEqual(vp.height);
          expect(r.height).toBeGreaterThanOrEqual(44);
          // One row: NEXT still fits beside PLAY AGAIN, inside the card's right column.
          expect(r.top, `${sel} in the row`).toBeGreaterThanOrEqual(row.top);
          expect(r.bottom, `${sel} in the row`).toBeLessThanOrEqual(row.bottom);
          expect(r.right, `${sel} inside the card`).toBeLessThanOrEqual((await rect(page, '.results-card')).right);
        }
      }

      // Scrolled to from the top (as Tab or a tap would), nothing the player uses lands under the strip.
      for (const sel of ['#initialsInput', '#btnSubmitScore', '#btnShare']) {
        await scrollModal(page, 'top');
        await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'nearest' }), sel);
        await settle(page);
        const [bar, el] = await rects(page, '.end-actions', sel);
        expect(el.bottom, `${sel} on screen`).toBeLessThanOrEqual(vp.height);
        expect(overlaps(bar, el), `${sel} under the strip: ${JSON.stringify({ bar, el })}`).toBe(false);
      }
      // Tab focus too: the focused POST button scrolls clear of the strip.
      await scrollModal(page, 'top');
      await page.locator('#btnSubmitScore').focus();
      await settle(page);
      expect(overlaps(...(await rects(page, '.end-actions', '#btnSubmitScore')))).toBe(false);
      expect(problems).toEqual([]);
    });
  }
}
