import { test, expect } from '@playwright/test';
import { APP, watchPage, racing } from './helpers.js';

// Ticket 0315: a tab left open across a deploy says NEW VERSION — TAP TO RELOAD on the title once
// a new service worker takes over a page that already had one (a first install is not an update),
// never during a race, and reloads only when the player asks. The suite blocks real service
// workers, so the page's controller is a stub and `controllerchange` is dispatched by hand.

const PILL = '#offlinePill';
const UPDATE = /NEW VERSION/;

/** Stub navigator.serviceWorker.controller; `had` = the page starts controlled. */
function stubController(page, had) {
  return page.addInitScript((had) => {
    const sw = navigator.serviceWorker;
    if (!sw) return;
    let ctl = had ? { postMessage() {} } : null;
    Object.defineProperty(sw, 'controller', { configurable: true, get: () => ctl });
    window.__takeOver = () => { ctl = { postMessage() {} }; sw.dispatchEvent(new Event('controllerchange')); };
  }, had);
}

/** Wait until main has registered the offline module (its listeners are attached). */
async function offlineLive(page) {
  await page.waitForFunction(() => window.__OT && window.__OT.offline && document.readyState === 'complete');
  await page.evaluate(() => window.__OT.offline());
}

test('first install says nothing; a new version taking over offers a reload', async ({ page }) => {
  const problems = watchPage(page);
  await stubController(page, false);
  await page.goto(`${APP}?debug`);
  await offlineLive(page);
  await page.evaluate(() => window.__takeOver()); // first-ever install: the page gets its worker
  await page.waitForTimeout(100);
  await expect(page.locator(PILL)).not.toHaveText(UPDATE);
  await page.evaluate(() => window.__takeOver()); // then a newer version replaces it
  await expect(page.locator(PILL)).toHaveText('🔄 NEW VERSION — TAP TO RELOAD');
  await expect(page.locator(PILL)).toBeVisible();
  expect(problems).toEqual([]);
});

test('the pill is a button that reloads once, and the new page has no pill', async ({ page }) => {
  const problems = watchPage(page);
  await stubController(page, true);
  await page.goto(`${APP}?debug`);
  await offlineLive(page);
  await page.evaluate(() => { window.__marker = 1; window.__takeOver(); });
  const pill = page.locator(PILL);
  await expect(pill).toHaveText(UPDATE);
  expect(await pill.evaluate((b) => b.tagName)).toBe('BUTTON');
  const box = await pill.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(24);
  // Keyboard path: a Tab player (the title presses a focused button on Enter only after Tab,
  // src/home.js; otherwise Enter races) reaches it and presses Enter.
  await page.waitForFunction(() => window.__OT.home());
  await page.keyboard.press('Tab');
  await pill.focus();
  await Promise.all([page.waitForEvent('load'), page.keyboard.press('Enter')]);
  expect(await page.evaluate(() => window.__marker)).toBeUndefined(); // a fresh page
  await offlineLive(page);
  await page.waitForTimeout(200);
  await expect(page.locator(PILL)).not.toHaveText(UPDATE); // controlled from the start: no change, no pill
  expect(problems).toEqual([]);
});

test('never during a race, and nothing reloads by itself', async ({ page }) => {
  const problems = watchPage(page);
  await stubController(page, true);
  await page.goto(`${APP}?debug`);
  await offlineLive(page);
  await page.evaluate(() => { window.__marker = 1; window.__OT.startRace({ mode: 'INFINITE' }); });
  await racing(page);
  await page.evaluate(() => window.__takeOver()); // the deploy lands mid-race
  await page.waitForTimeout(300);
  await expect(page.locator(PILL)).toBeHidden();
  await expect(page.locator('text=NEW VERSION >> visible=true')).toHaveCount(0);
  expect(await page.evaluate(() => window.__marker)).toBe(1); // no reload
  expect(problems).toEqual([]);
});
