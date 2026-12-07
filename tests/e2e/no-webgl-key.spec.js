import { test, expect } from '@playwright/test';
import { APP, watchPage } from './helpers.js';

// Ticket 0343: with WebGL turned off (a browser or school policy), T asks for a 3D view that
// can't exist. The key must say why, once per tab, and leave the race in 2D.
const WHY = '3D needs WebGL, which this browser has turned off.';

async function noWebGL(page) {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return /webgl/i.test(type) ? null : get.call(this, type, ...rest);
    };
  });
}

const box = (page) => page.locator('#announcerMain');

test('T with WebGL off says why once and stays 2D (0343)', async ({ page }) => {
  const problems = watchPage(page);
  await noWebGL(page);
  await page.goto(APP + '?debug');
  await page.waitForFunction(() => window.__OT && window.__OT.view);
  await page.keyboard.press('KeyT');
  await expect(page.locator('#announcerSub')).toHaveText(WHY);
  await expect(box(page)).toBeVisible();
  await expect.poll(() => box(page).evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
  // In the live region, and visible (a visibility:hidden child is skipped by screen readers).
  expect(await page.locator('#announcerContainer').getAttribute('aria-live')).toBe('polite');
  // Readable: inside the viewport, not clipped.
  const r = await box(page).boundingBox();
  const vp = page.viewportSize();
  expect(r.x).toBeGreaterThanOrEqual(0);
  expect(r.x + r.width).toBeLessThanOrEqual(vp.width);
  expect(r.y).toBeGreaterThanOrEqual(0);
  expect(await page.evaluate(() => window.__OT.view().mode)).toBe('2d');
  // A second press in the same tab says nothing new: count every write to the box's text.
  await page.evaluate(() => {
    window.__writes = 0;
    new MutationObserver(() => { window.__writes++; }).observe(document.getElementById('announcerText'), { childList: true, characterData: true, subtree: true });
  });
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(250);
  expect(await page.evaluate(() => window.__writes)).toBe(0);
  expect(await page.evaluate(() => window.__OT.view().mode)).toBe('2d');
  expect(problems).toEqual([]);
});

test('T with WebGL off: phone width keeps the message on screen (0343)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const problems = watchPage(page);
  await noWebGL(page);
  await page.goto(APP + '?debug&view=3d');
  await page.waitForFunction(() => window.__OT && window.__OT.view);
  // The ?view=3d deep link asks for 3D too: it says why on its own.
  await expect(page.locator('#announcerSub')).toHaveText(WHY);
  await expect.poll(() => box(page).evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
  const r = await box(page).boundingBox();
  expect(r.x).toBeGreaterThanOrEqual(0);
  expect(r.x + r.width).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => window.__OT.view().mode)).toBe('2d');
  expect(problems).toEqual([]);
});

test('T with WebGL on still flips to 3D, no WebGL message (0343)', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto(APP + '?debug');
  await page.waitForFunction(() => window.__OT && window.__OT.view);
  await page.keyboard.press('KeyT');
  await page.waitForFunction(() => window.__OT.view().mode === '3d');
  await expect(page.locator('#announcerSub')).not.toHaveText(WHY);
  expect(problems).toEqual([]);
});
