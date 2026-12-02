// Menus can be pinch-zoomed, races can't (ticket 0319, WCAG 1.4.4 Resize Text).
// The viewport meta no longer locks zoom; CSS touch-action does the locking, and only on the racing
// surface: body.race-on (main's loop sets it while the race steps), the canvas and the touch kit.
// Pinches are real two-finger touches through CDP, so the browser's own gesture pipeline decides.
import { test, expect } from '@playwright/test';
import { APP, watchPage, stubAds, touchReady } from './helpers.js';

const SAVE_KEY = 'outatime_cruisn_88_save_v2';
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const scale = (page) => page.evaluate(() => window.visualViewport.scale);
const touchAction = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => getComputedStyle(e).touchAction), sel);

// Two fingers 40 px apart at (x, y) spread to 260 px apart (or back: pinchIn), in small steps like a real pinch.
const pinchOut = (page, x, y) => pinch(page, x, y, 40, 260);
const pinchIn = (page, x, y) => pinch(page, x, y, 260, 40);
async function pinch(page, x, y, from, to) {
  const cdp = await page.context().newCDPSession(page);
  const pts = (d) => [{ x: x - d / 2, y, id: 1 }, { x: x + d / 2, y, id: 2 }]
    .map((p) => ({ ...p, radiusX: 8, radiusY: 8, force: 1 }));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(from) });
  const step = to > from ? 20 : -20;
  for (let d = from + step; step > 0 ? d <= to : d >= to; d += step) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d) });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(300);
  await cdp.detach();
}

test('neither page locks zoom in its viewport meta', async ({ page }) => {
  for (const path of ['', 'pad.html']) {
    const html = await (await page.request.get(`${APP}${path}`)).text();
    const meta = html.match(/<meta name="viewport" content="([^"]*)"/)[1];
    expect(meta, path || 'index.html').not.toMatch(/user-scalable|maximum-scale/);
    expect(meta).toContain('viewport-fit=cover');
  }
});

test('the title zooms with a pinch; menu buttons take no double-tap zoom', async ({ page }) => {
  stubAds(page);
  const problems = watchPage(page);
  await page.addInitScript((key) => localStorage.setItem(key, JSON.stringify({ bestScore: 5000, controls: { coachSeen: true } })), SAVE_KEY);
  await page.goto(APP);
  await expect(page.locator('#btnStartRace')).toBeVisible();
  expect(await touchAction(page, '#btnStartRace, #btnPlayAgain')).toEqual(['manipulation', 'manipulation']);
  expect(await touchAction(page, 'body')).toEqual(['manipulation']);
  expect(await scale(page)).toBe(1);
  await pinchOut(page, 195, 300);
  expect(await scale(page)).toBeGreaterThan(1.2);
  expect(problems).toEqual([]);
});

test('mid-race every touch surface locks gestures and a pinch on the steer zone does not zoom', async ({ page }) => {
  await page.addInitScript((key) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem(key, JSON.stringify({ bestScore: 5000, controls: { coachSeen: true } }));
      sessionStorage.setItem('seeded', '1');
    }
  }, SAVE_KEY);
  await page.goto(`${APP}?debug`);
  await page.evaluate(() => window.__OT.startRace());
  await touchReady(page);
  await page.waitForFunction(() => document.body.classList.contains('race-on'));
  expect(await touchAction(page, '#gameCanvas, .tc-layer, body')).toEqual(['none', 'none', 'none']);
  const kit = await touchAction(page, '.tc-layer .tc-btn');
  expect(kit.length).toBeGreaterThan(3);
  expect(kit.every((v) => v === 'none')).toBe(true);
  // HUD buttons (pause gear, steering mode) too.
  expect(await touchAction(page, '#btnHudSettings, #btnSteerMode')).toEqual(['none', 'none']);
  // Two fingers on the left half (the steer zone) spread apart: the page must not zoom. The touch kit's
  // touchstart guard also refuses it, so this pins the behaviour; the touch-action checks above are the CSS proof.
  await pinchOut(page, 110, 600);
  expect(await scale(page)).toBe(1);
  expect(await page.evaluate(() => window.__OT.GameState.status)).toBe('PLAYING');
});

test('pad page: the code screen zooms, the controller surface locks gestures', async ({ page }) => {
  await page.goto(`${APP}pad.html`);
  await expect(page.locator('#padCodeIn')).toBeVisible();
  expect(await touchAction(page, 'body, .pad-join .pad-cta')).toEqual(['manipulation', 'manipulation']);
  await pinchOut(page, 195, 420);
  expect(await scale(page)).toBeGreaterThan(1.2);
  await pinchIn(page, 195, 422);
  await pinchIn(page, 195, 422);
  expect(await scale(page)).toBeLessThanOrEqual(1.01);
  await page.evaluate(() => { document.getElementById('pad').dataset.state = 'drive'; });
  expect(await touchAction(page, '#padDrive, #padGas, #padBrake, #padWheel, #padStart')).toEqual(['none', 'none', 'none', 'none', 'none']);
});

test('a page zoomed on the title can be pinched back out mid-race, then the race locks again', async ({ page }) => {
  await page.addInitScript((key) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem(key, JSON.stringify({ bestScore: 5000, controls: { coachSeen: true } }));
      sessionStorage.setItem('seeded', '1');
    }
  }, SAVE_KEY);
  await page.goto(`${APP}?debug`);
  await touchReady(page);
  await pinchOut(page, 195, 300);
  expect(await scale(page)).toBeGreaterThan(1.2);
  await page.evaluate(() => window.__OT.startRace());
  await page.waitForFunction(() => document.body.classList.contains('race-on'));
  await expect.poll(() => touchAction(page, '#gameCanvas')).toEqual(['pinch-zoom']);
  // CDP touch points are screen (visual viewport) pixels, so the screen centre is always on the page.
  for (let i = 0; i < 4 && (await scale(page)) > 1.01; i++) await pinchIn(page, 195, 422);
  expect(await scale(page)).toBeLessThanOrEqual(1.01);
  await expect.poll(() => touchAction(page, '#gameCanvas')).toEqual(['none']);
  expect((await touchAction(page, '#gameCanvas, .tc-layer, .tc-layer .tc-btn')).every((v) => v === 'none')).toBe(true);
});

test('text fields are at least 16 px, so focusing one never zooms the page on iOS', async ({ page }) => {
  await page.goto(APP);
  const small = await page.evaluate(() => [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, select')]
    .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.id || e.className));
  expect(small).toEqual([]);
});

test('pad page: zoomed on the code screen, driving can pinch back out, then locks', async ({ page }) => {
  await page.goto(`${APP}pad.html`);
  await pinchOut(page, 195, 420);
  expect(await scale(page)).toBeGreaterThan(1.2);
  await page.evaluate(() => { document.getElementById('pad').dataset.state = 'drive'; });
  for (let i = 0; i < 4 && (await scale(page)) > 1.01; i++) await pinchIn(page, 195, 422);
  expect(await scale(page)).toBeLessThanOrEqual(1.01);
  expect(await touchAction(page, 'body, #padRotate, #padGas')).toEqual(['none', 'none', 'none']);
});
