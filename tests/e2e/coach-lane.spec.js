// The touch controls keep clear of the coach tip's card (0225: "the controls avoid the coach where
// it really shows"). The card's width follows its tip's text, and a tip can change mid-race (a
// short obstacle tip, then the long slingshot one): the controls must follow the card's new box,
// not the one it had at the last header resize. Main went red on this at 667x375 with HUD LARGE:
// the crew SPECIAL button sat under a tip that had grown after the last relayout.
import { test, expect } from '@playwright/test';
import { APP, watchPage, racing, nextFrames, touchReady } from './helpers.js';

const SAVE = 'outatime_cruisn_88_save_v2';
const LONG = 'Graze the gold ring for a slingshot — or go RIGHT ▶';

test('a coach tip that grows mid-race moves the touch controls off its card (667x375, HUD LARGE)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const problems = watchPage(page);
  await page.addInitScript((k) => localStorage.setItem(k, JSON.stringify({
    initials: 'CLD', onboarded: true, controls: { coachSeen: true }, settings: { hud: 'large' } })), SAVE);
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT?.startRace);
  await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
  await touchReady(page);
  await racing(page);
  await page.waitForFunction(() => document.getElementById('interactiveCoachBanner').style.opacity === '1', null, { timeout: 30_000 });
  // Hold the race (no new tip text), lay the controls out around a short tip, then grow the tip
  // the way the race does: only its text changes.
  await page.evaluate(() => {
    window.__OT.pause();
    document.getElementById('coachDesc').textContent = 'Jump it';
    // hud-size.spec's worst case: a wide speed card leaves no room to dock the tip as a chip.
    document.getElementById('hudFluxLabel').textContent = '⚡ WARP READY';
    document.getElementById('hudScore').textContent = `${(1234567).toLocaleString()} PTS`;
    document.getElementById('hudSpeed').textContent = '188';
    return document.fonts.ready;
  });
  await nextFrames(page, 4); // the header resize re-lays the controls on its next frame
  await page.evaluate(() => window.__OT.touch().relayout()); // and laid out once more here, around the short tip for sure
  const before = await page.evaluate(() => document.getElementById('coachCard').getBoundingClientRect().width);
  await page.evaluate((t) => { document.getElementById('coachDesc').textContent = t; }, LONG);
  await nextFrames(page, 4);
  const m = await page.evaluate(() => {
    const box = (el) => (({ left, right, top, bottom }) => ({ id: el.id, left, right, top, bottom }))(el.getBoundingClientRect());
    const shown = (el) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none';
    const pads = [...document.querySelectorAll('#touchControlsLayer > .tc-btn:not(.tc-hidden), #tcStick:not(.tc-hidden)')].filter(shown).map(box);
    const docked = document.getElementById('interactiveCoachBanner').classList.contains('tc-coach-docked');
    // The box the controls were last laid out around (touch-ui.js measureEnv: the message lane).
    const lane = window.__OT.touch().layoutNow().env.lane;
    return { coach: box(document.getElementById('coachCard')), pads, docked, lane };
  });
  const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
  expect(m.docked, 'the tip shows as the full card, not the docked chip').toBe(false);
  expect(m.coach.right - m.coach.left - before, 'the long tip widened the card').toBeGreaterThan(150);
  // Whether a control lands under the card depends on where the rest of the HUD sits; the lane
  // not covering the card is the bug every time.
  expect(m.lane, 'the controls know where the coach tip is').not.toBeNull();
  expect(m.lane.x0, 'the controls avoid the tip\'s left end').toBeLessThanOrEqual(m.coach.left);
  expect(m.lane.x1, 'the controls avoid the tip\'s right end').toBeGreaterThanOrEqual(m.coach.right);
  expect(m.lane.y1, 'the controls avoid the tip\'s bottom').toBeGreaterThanOrEqual(m.coach.bottom);
  expect(m.pads.length, 'touch controls on screen').toBeGreaterThan(3);
  expect(m.pads.filter((p) => hit(m.coach, p)).map((p) => p.id), 'controls under the coach tip').toEqual([]);
  expect(problems).toEqual([]);
  await ctx.close();
});

test('the docked coach chip following the HUD cards never re-lays the controls (667x375)', async ({ browser }) => {
  // The chip's width tracks the clock and speed cards every few frames; it sits in the header band,
  // so the controls have nothing to move for: a relayout per resize would thrash layout.
  const ctx = await browser.newContext({ viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const problems = watchPage(page);
  await page.addInitScript((k) => {
    localStorage.setItem(k, JSON.stringify({ initials: 'CLD', onboarded: true, controls: { coachSeen: true } }));
  }, SAVE);
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT?.startRace);
  await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
  await touchReady(page);
  await racing(page);
  await page.waitForFunction(() => document.getElementById('interactiveCoachBanner').classList.contains('tc-coach-docked'), null, { timeout: 30_000 });
  await nextFrames(page, 2);
  // Every relayout measures the fork banner laid out (touch-ui.js measureEnv un-hides it for one read).
  await page.evaluate((t) => {
    window.__OT.pause(); // hold the race so only this test writes the HUD
    document.getElementById('coachDesc').textContent = t; // a two-line tip fills the chip's width
    window.__relayouts = 0;
    new MutationObserver((ms) => { window.__relayouts += ms.length; })
      .observe(document.getElementById('forkChoiceBanner'), { attributes: true, attributeFilter: ['class'] });
  }, LONG);
  await nextFrames(page, 2);
  await page.evaluate(() => { window.__relayouts = 0; });
  const widths = new Set();
  // The clock card changes width the way a race does: the gap to the car ahead.
  for (let i = 0; i < 12; i++) {
    await page.evaluate((n) => {
      document.getElementById('hudTime').textContent = n % 2 ? '0:02.7' : '10:02.7';
      document.getElementById('hudGapAhead').textContent = n % 2 ? '▲ RIN +1.9s' : '▲ RIN +1:12.4s ▲▲';
    }, i);
    await nextFrames(page, 2);
    widths.add(await page.evaluate(() => Math.round(document.getElementById('coachCard').getBoundingClientRect().width)));
  }
  expect(widths.size, 'the chip followed the HUD cards').toBeGreaterThan(1);
  expect(await page.evaluate(() => document.getElementById('interactiveCoachBanner').classList.contains('tc-coach-docked')), 'still docked').toBe(true);
  expect(await page.evaluate(() => window.__relayouts), 'relayouts (2 class writes each)').toBe(0);
  expect(problems).toEqual([]);
  await ctx.close();
});
