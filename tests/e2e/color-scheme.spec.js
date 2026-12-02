// The game is dark-only and says so (ticket 0321): the page declares `color-scheme: dark`, so native
// controls, selection and the OS scrollbar render dark, and the scrolling menus (Settings, Garage)
// draw a thin-coloured neon thumb on a transparent track instead of a light OS scrollbar.
import { test, expect } from '@playwright/test';
import { APP, watchPage } from './helpers.js';

const KEY = 'outatime_cruisn_88_save_v2';

/** The scheme and scrollbar colours a menu's scroller computes, and whether it really scrolls. */
const scroller = (page, sel) => page.evaluate((s) => {
  const el = document.querySelector(s);
  const cs = getComputedStyle(el);
  return { scheme: cs.colorScheme, bar: cs.scrollbarColor, scrolls: el.scrollHeight > el.clientHeight };
}, sel);

test('the page declares a dark colour scheme and the menus a neon scrollbar', async ({ page }) => {
  const problems = watchPage(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript((k) => localStorage.setItem(k, JSON.stringify({ onboarded: true })), KEY);
  await page.goto(APP);
  await expect(page.locator('#btnOpenSettings')).toBeVisible();
  await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'dark');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('dark');
  // A native control inherits it, so the UA paints sliders and fields in their dark form.
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('#settingsModal input[type="range"]')).colorScheme)).toBe('dark');

  await page.locator('#btnOpenSettings').click();
  await expect(page.locator('#settingsModal')).toBeVisible();
  const settings = await scroller(page, '#settingsModal');
  // Settings is taller than a 720 px window, so this is a scrollbar the player really sees.
  expect(settings.scrolls).toBe(true);
  expect(settings.scheme).toBe('dark');
  expect(settings.bar).not.toBe('auto');
  expect(settings.bar).toMatch(/transparent|rgba\(0, 0, 0, 0\)/);
  await page.locator('#btnSettingsDone').click();
  await expect(page.locator('#settingsModal')).toBeHidden();

  await page.locator('#btnOpenGarageFromTitle').click();
  await expect(page.locator('#garageModal')).toBeVisible();
  const garage = await scroller(page, '#garageModal');
  expect(garage.scrolls).toBe(true);
  expect(garage.scheme).toBe('dark');
  expect(garage.bar).not.toBe('auto');
  // An ad frame (Marquee injects them into the menu slots) keeps the default scheme: a dark frame
  // around a light ad document would get an opaque white backdrop instead of staying see-through.
  expect(await page.evaluate(() => {
    const f = document.createElement('iframe');
    document.getElementById('titleAd').appendChild(f);
    const s = getComputedStyle(f).colorScheme;
    f.remove();
    return s;
  })).toBe('normal');
  expect(problems).toEqual([]);
});

test('the phone pad page declares the dark scheme too', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto(`${APP}pad.html`);
  await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'dark');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('dark');
  expect(problems).toEqual([]);
});
