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

test('the pill is a 44 px button a Tab player reaches; Enter reloads once, and the new page has no pill', async ({ page }) => {
  const problems = watchPage(page);
  await stubController(page, true);
  await page.goto(`${APP}?debug`);
  await offlineLive(page);
  await page.evaluate(() => { window.__marker = 1; window.__takeOver(); });
  const pill = page.locator(PILL);
  await expect(pill).toHaveText(UPDATE);
  expect(await pill.evaluate((b) => b.tagName)).toBe('BUTTON');
  expect((await pill.boundingBox()).height).toBeGreaterThanOrEqual(44); // an action now (§3.5)
  expect(await pill.getAttribute('title')).toMatch(/new version/i);
  // Keyboard path: Tab until the pill has focus (the title presses a focused button on Enter only
  // after Tab, src/home.js; otherwise Enter races), then Enter.
  await page.waitForFunction(() => window.__OT.home());
  let reached = false;
  for (let i = 0; i < 30 && !reached; i++) {
    await page.keyboard.press('Tab');
    reached = await page.evaluate(() => document.activeElement && document.activeElement.id === 'offlinePill');
  }
  expect(reached).toBe(true);
  await Promise.all([page.waitForEvent('load'), page.keyboard.press('Enter')]);
  expect(await page.evaluate(() => window.__marker)).toBeUndefined(); // a fresh page
  await offlineLive(page);
  expect((await page.evaluate(() => window.__OT.offline())).updateReady).toBe(false); // controlled from the start: no change
  await expect(page.locator(PILL)).not.toHaveText(UPDATE);
  expect(problems).toEqual([]);
});

test('a gamepad reloads with Y on the title', async ({ page }) => {
  const problems = watchPage(page);
  await page.addInitScript(() => {
    const pad = { connected: true, index: 0, id: 'test pad', mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.__pad = pad;
    navigator.getGamepads = () => [pad];
  });
  await stubController(page, true);
  await page.goto(`${APP}?debug`);
  await offlineLive(page);
  await page.waitForFunction(() => window.__OT.home());
  await page.evaluate(() => { window.__marker = 1; window.__takeOver(); });
  await expect(page.locator(PILL)).toHaveText(UPDATE);
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => { window.__pad.buttons[3].pressed = true; })]);
  expect(await page.evaluate(() => window.__marker)).toBeUndefined();
  expect(problems).toEqual([]);
});

test('never during a race or on the results; it waits for the title, and nothing reloads by itself', async ({ page }) => {
  const problems = watchPage(page);
  await stubController(page, true);
  await page.goto(`${APP}?debug`);
  await offlineLive(page);
  await page.evaluate(() => { window.__marker = 1; window.__OT.startRace({ mode: 'INFINITE' }); });
  await racing(page);
  await page.evaluate(() => window.__takeOver()); // the deploy lands mid-race
  expect((await page.evaluate(() => window.__OT.offline())).updateReady).toBe(true);
  await expect(page.locator(PILL)).toBeHidden();
  await expect(page.locator('text=NEW VERSION >> visible=true')).toHaveCount(0);
  await page.evaluate(() => window.__OT.finishRun());
  await expect(page.locator('#gameOverModal')).toBeVisible();
  await expect(page.locator('text=NEW VERSION >> visible=true')).toHaveCount(0);
  await page.keyboard.press('Escape'); // results → home
  await expect(page.locator(PILL)).toBeVisible();
  await expect(page.locator(PILL)).toHaveText(UPDATE);
  expect(await page.evaluate(() => window.__marker)).toBe(1); // no reload by itself
  expect(problems).toEqual([]);
});
