// Hover glows and lifts apply only where a pointer can hover (ticket 0323). On a phone the last
// tapped element keeps `:hover` until the next tap elsewhere, so without the `(hover: hover)` guard
// a title icon stayed lit after its sheet closed, as if it were selected. Mouse hover and the
// keyboard / pad `:focus-visible` glow are unchanged.
import { test, expect } from '@playwright/test';
import { APP, watchPage } from './helpers.js';

const KEY = 'outatime_cruisn_88_save_v2';
const ICON = '#btnOpenSettings';
const TAPPED = '#btnMuteStartModal';

/** The settings icon's round badge: the span the hover rule lights up. */
const badge = (page, icon = ICON) => page.evaluate((sel) => {
  const cs = getComputedStyle(document.querySelector(`${sel} > span`));
  return { shadow: cs.boxShadow, border: cs.borderColor };
}, icon);

const onboarded = (page) => page.addInitScript((k) => localStorage.setItem(k, JSON.stringify({ onboarded: true })), KEY);

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('a tapped title icon does not stay lit after the tap', async ({ page }) => {
    const problems = watchPage(page);
    await onboarded(page);
    await page.goto(APP);
    await expect(page.locator(TAPPED)).toBeVisible();
    expect(await page.evaluate(() => matchMedia('(hover: hover)').matches)).toBe(false);
    const resting = await badge(page, TAPPED);

    // SOUND toggles in place (no sheet covers it), so two taps leave everything as it was except
    // the phone's sticky `:hover`. Whether a synthetic tap leaves it stuck differs between Chromium
    // builds, so a pointer is also parked on the icon: `:hover` then matches for certain, and on a
    // device that can't hover it must not light anything.
    await page.locator(TAPPED).tap();
    await page.locator(TAPPED).tap();
    const box = await page.locator(TAPPED).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect.poll(() => page.evaluate((sel) => document.querySelector(sel).matches(':hover'), TAPPED)).toBe(true);
    expect(await badge(page, TAPPED)).toEqual(resting);
    expect(problems).toEqual([]);
  });
});

test.describe('with a mouse', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('hover still lights the icon, and keyboard focus still shows its glow', async ({ page }) => {
    const problems = watchPage(page);
    await onboarded(page);
    await page.goto(APP);
    await expect(page.locator(ICON)).toBeVisible();
    expect(await page.evaluate(() => matchMedia('(hover: hover)').matches)).toBe(true);
    await page.mouse.move(0, 0);
    const resting = await badge(page);

    await page.locator(ICON).hover();
    await expect.poll(() => badge(page)).not.toEqual(resting);
    const lit = await badge(page);
    expect(lit.border).toBe('rgb(0, 240, 255)');

    await page.mouse.move(0, 0);
    await expect.poll(() => badge(page)).toEqual(resting);
    // Keyboard focus (focus-visible) shows the same glow, mouse or not.
    await page.locator(ICON).focus();
    await page.keyboard.press('Shift');
    await expect.poll(() => page.evaluate((s) => document.querySelector(s).matches(':focus-visible'), ICON)).toBe(true);
    await expect.poll(() => badge(page)).toEqual(lit);
    expect(problems).toEqual([]);
  });
});
