// Data Saver (ticket 0339): the browser said "spend less data", so the ~3.6 MB offline precache
// waits for a tap on the title pill instead of downloading on the first visit. Chromium is the
// only engine with navigator.connection.saveData; the test stubs it to switch it on and off.
import { test, expect } from '@playwright/test';
import { APP, watchPage } from './helpers.js';

test.use({ serviceWorkers: 'allow' });

/** navigator.connection with a switchable saveData, on every page of the context. */
function stubConnection(page, saveData) {
  return page.addInitScript((on) => {
    const conn = new EventTarget();
    conn.saveData = on;
    window.__setSaveData = (v) => { conn.saveData = v; conn.dispatchEvent(new Event('change')); };
    Object.defineProperty(Navigator.prototype, 'connection', { configurable: true, get: () => conn });
  }, saveData);
}

// The worker script is fetched by the browser, not the page: listen on the context.
const swRequests = (page) => {
  const seen = [];
  page.context().on('request', (r) => { if (/\/outatime\/sw\.js(\?|$)/.test(r.url())) seen.push(r.url()); });
  return seen;
};

const registered = (page) => page.evaluate(async () => Boolean(await navigator.serviceWorker.getRegistration('/outatime/')));

for (const [w, h] of [[1280, 720], [390, 844]]) {
  test(`Data Saver on: no sw.js until the pill is tapped, then it saves for offline (${w}x${h})`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: w, height: h });
    const problems = watchPage(page);
    await stubConnection(page, true);
    const sw = swRequests(page);
    await page.goto(`${APP}?debug`);
    const pill = page.locator('#offlinePill');
    await expect(pill).toHaveText('✈️ SAVE DATA ON · TAP FOR OFFLINE', { timeout: 20_000 });
    await page.waitForLoadState('networkidle');
    expect(sw).toEqual([]);
    expect(await registered(page)).toBe(false);
    // A real button: on screen, at least 44 px tall, text not clipped.
    const box = await pill.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(w);
    expect(box.y + box.height).toBeLessThanOrEqual(h);
    expect(await pill.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await page.screenshot({ path: `test-results/data-saver-${w}x${h}.png` });

    await pill.click();
    await expect(pill).toHaveText(/SAVING FOR OFFLINE|READY FOR OFFLINE/);
    await expect(pill).toHaveText(/READY FOR OFFLINE/, { timeout: 40_000 });
    expect(sw.length).toBeGreaterThan(0);
    expect(await registered(page)).toBe(true);
    expect(problems).toEqual([]);
  });
}

test('Data Saver switched off mid-session starts the offline save by itself', async ({ page }) => {
  test.setTimeout(90_000);
  const problems = watchPage(page);
  await stubConnection(page, true);
  const sw = swRequests(page);
  await page.goto(`${APP}?debug`);
  const pill = page.locator('#offlinePill');
  await expect(pill).toHaveText(/SAVE DATA ON/, { timeout: 20_000 });
  await page.waitForLoadState('networkidle');
  expect(sw).toEqual([]);
  await page.evaluate(() => window.__setSaveData(false));
  await expect(pill).toHaveText(/READY FOR OFFLINE/, { timeout: 40_000 });
  expect(await registered(page)).toBe(true);
  expect(problems).toEqual([]);
});

test('a gamepad saves for offline with Y on the title', async ({ page }) => {
  test.setTimeout(90_000);
  const problems = watchPage(page);
  await page.addInitScript(() => {
    const pad = { connected: true, index: 0, id: 'test pad', mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.__pad = pad;
    navigator.getGamepads = () => [pad];
  });
  await stubConnection(page, true);
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT.home());
  const pill = page.locator('#offlinePill');
  await expect(pill).toHaveText(/SAVE DATA ON/, { timeout: 20_000 });
  await expect(pill).toHaveAttribute('title', /gamepad: Y/);
  await page.evaluate(() => { window.__pad.buttons[3].pressed = true; });
  await expect(pill).toHaveText(/READY FOR OFFLINE/, { timeout: 40_000 });
  expect(problems).toEqual([]);
});

test('a worker saved before Data Saver was turned on is kept and still reports ready', async ({ page }) => {
  test.setTimeout(90_000);
  const problems = watchPage(page);
  await page.addInitScript(() => { if (sessionStorage.getItem('ds-on')) Object.defineProperty(Navigator.prototype, 'connection', { configurable: true, get: () => ({ saveData: true, addEventListener() {} }) }); });
  await page.goto(`${APP}?debug`);
  const pill = page.locator('#offlinePill');
  await expect(pill).toHaveText(/READY FOR OFFLINE/, { timeout: 40_000 });
  await page.evaluate(() => sessionStorage.setItem('ds-on', '1'));
  await page.reload();
  expect(await page.evaluate(() => navigator.connection.saveData)).toBe(true);
  await expect(pill).toHaveText(/READY FOR OFFLINE/, { timeout: 20_000 });
  expect(await registered(page)).toBe(true);
  expect(problems).toEqual([]);
});
