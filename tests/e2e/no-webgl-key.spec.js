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

/** On screen, inside the viewport and on top: nothing (the title layer) covers its centre. */
async function readable(page) {
  await expect(page.locator('#announcerSub')).toHaveText(WHY);
  await expect.poll(() => box(page).evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
  const vp = page.viewportSize();
  const r = await box(page).boundingBox();
  expect(r.x).toBeGreaterThanOrEqual(0);
  expect(r.y).toBeGreaterThanOrEqual(0);
  expect(r.x + r.width).toBeLessThanOrEqual(vp.width);
  expect(r.y + r.height).toBeLessThanOrEqual(vp.height);
  expect(await box(page).evaluate((el) => {
    el.style.pointerEvents = 'auto'; // the box is pointer-events:none; let it take the probe for a moment
    const b = el.getBoundingClientRect();
    const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
    el.style.pointerEvents = '';
    return el.contains(hit);
  })).toBe(true);
  // In the live region, and visible there (a visibility:hidden child is skipped by screen readers).
  expect(await page.locator('#announcerContainer').getAttribute('aria-live')).toBe('polite');
  expect(await box(page).evaluate((el) => getComputedStyle(el).visibility)).toBe('visible');
  expect(await page.evaluate(() => window.__OT.view().mode)).toBe('2d');
}

test('T with WebGL off says why once and stays 2D (0343)', async ({ page }) => {
  const problems = watchPage(page);
  await noWebGL(page);
  await page.goto(APP + '?debug');
  await page.waitForFunction(() => window.__OT && window.__OT.view);
  await page.keyboard.press('KeyT');
  await readable(page);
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

test('WebGL off on a phone: tapping the dim VIEW pill says why (0343)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const problems = watchPage(page);
  await noWebGL(page);
  await page.goto(APP + '?debug');
  await page.waitForFunction(() => window.__OT && window.__OT.view);
  const pill = page.locator('#btnViewMode');
  await expect(pill).toHaveAttribute('aria-disabled', 'true');
  await pill.click({ force: true }); // Playwright won't click an aria-disabled element; a real tap does
  await readable(page);
  expect(problems).toEqual([]);
});

test('WebGL off: a ?view=3d link says why on its own (0343)', async ({ page }) => {
  const problems = watchPage(page);
  await noWebGL(page);
  await page.goto(APP + '?debug&view=3d');
  await page.waitForFunction(() => window.__OT && window.__OT.view);
  await readable(page);
  expect(problems).toEqual([]);
});
