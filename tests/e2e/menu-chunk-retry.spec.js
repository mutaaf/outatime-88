import { test, expect } from '@playwright/test';
import { APP, watchPage, racing } from './helpers.js';

// Ticket 0349: a title menu whose chunk failed to download is not dead for the rest of the tab.
// The failed tap says so on index.html's one-line note (#bootNote, the channel 0312 / 0325 use)
// and the next tap fetches the chunk again. Same idea as race-chunk-retry.spec.js (0325).

const NOTE = '#bootNote';
const CHUNKS = /\/assets\/(garage-ui|settings-panel|level-select|racer-ui|racer-panel|results-ui)-[\w-]+\.js$/;
const MENUS = [
  { label: 'GARAGE', button: '#btnOpenGarageFromTitle', panel: '#garageModal', close: '#btnCloseGarage' },
  { label: 'SETTINGS', button: '#btnOpenSettings', panel: '#settingsModal', close: '#btnSettingsDone' },
  { label: 'EVENTS', button: '#btnOpenEvents', panel: '#levelSelectGrid button', close: '#btnCloseEvents' },
  { label: 'RANKS', button: '#btnOpenLeaderboard', panel: '#leaderboardModal', close: '#btnCloseLeaderboard' },
  { label: 'RACER', button: '#btnRacer', panel: '#racerModal' },
];
// An unhandled rejection is a pageerror: never let one through (only the aborted requests' logs).
const benign = (p) => !p.startsWith('pageerror:') && /Failed to fetch dynamically imported module|net::ERR_FAILED|Failed to load resource/.test(p);

async function brokenTitle(page, url = `${APP}?debug`) {
  const problems = watchPage(page);
  const net = { broken: true };
  await page.route(CHUNKS, (r) => (net.broken ? r.abort() : r.continue()));
  // src/offline.js reloads once on a failed preload (a stale deploy); here that reload is spent.
  await page.addInitScript(() => window.addEventListener('vite:preloadError', (e) => e.stopImmediatePropagation()));
  await page.goto(url);
  await page.waitForFunction(() => window.__otBooted && window.__OT && window.__OT.GameState.status === 'TITLE');
  return { problems, net };
}

test('every title menu says so when its chunk fails, and opens on the next tap', async ({ page }) => {
  const { problems, net } = await brokenTitle(page);
  let loads = 0;
  page.on('load', () => { loads++; });
  for (const m of MENUS) {
    await page.locator(m.button).click();
    await expect(page.locator(NOTE)).toContainText(`tap ${m.label} again`);
    await expect(page.locator(m.panel).first()).toBeHidden();
    await expect(page.locator(m.button)).toBeVisible(); // EVENTS closed its empty panel again
  }
  expect(await page.evaluate(() => window.__OT.GameState.status)).toBe('TITLE');

  net.broken = false;
  for (const m of MENUS) {
    await page.locator(m.button).click();
    await expect(page.locator(m.panel).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.locator(NOTE)).toBeHidden();
    if (m.close) {
      await page.locator(m.close).click();
      await expect(page.locator(m.button)).toBeVisible();
    }
  }
  expect(loads).toBe(0); // the same page, no reload
  expect(problems.filter((p) => !benign(p))).toEqual([]);
});

test('a failed SETTINGS or pause sheet mid-race leaves the race driving, not stuck paused', async ({ page }) => {
  const { problems, net } = await brokenTitle(page);
  await page.locator('#btnOpenGarageFromTitle').click();
  await expect(page.locator(NOTE)).toContainText('tap GARAGE again');
  await page.evaluate(() => window.__OT.startRace());
  await expect(page.locator(NOTE)).toBeHidden(); // a menu's note never rides into the race
  await racing(page);
  await page.locator('#btnHudSettings').click();
  await expect(page.locator(NOTE)).toContainText('tap SETTINGS again');
  expect(await page.evaluate(() => window.__OT.GameState.status)).toBe('PLAYING');
  await page.keyboard.press('Escape'); // the pause sheet is the garage modal
  await expect(page.locator(NOTE)).toContainText('tap GARAGE again');
  expect(await page.evaluate(() => window.__OT.GameState.status)).toBe('PLAYING');
  // Alt-Tab / a hidden tab pauses through the same panel: with nobody steering it stays paused.
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator(NOTE)).toContainText('tap SETTINGS again');
  expect(await page.evaluate(() => window.__OT.GameState.status)).toBe('PAUSED');

  net.broken = false;
  await page.locator('#btnHudSettings').click();
  await expect(page.locator('#settingsModal')).toBeVisible({ timeout: 15_000 });
  expect(await page.evaluate(() => window.__OT.GameState.status)).toBe('PAUSED');
  await page.locator('#btnSettingsDone').click();
  await page.waitForFunction(() => window.__OT.GameState.status === 'PLAYING');
  expect(problems.filter((p) => !benign(p))).toEqual([]);
});

test.describe('phone, touch (390x844)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the GARAGE note is readable on top, and the next tap opens the garage', async ({ page }) => {
    const { net } = await brokenTitle(page);
    await page.locator('#btnOpenGarageFromTitle').tap();
    await expect(page.locator(NOTE)).toContainText('tap GARAGE again');
    const box = await page.locator(NOTE).boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    const onTop = await page.evaluate(({ x, y }) => Boolean(document.elementFromPoint(x, y)?.closest('#bootNote')), { x: box.x + 20, y: box.y + box.height / 2 });
    expect(onTop).toBe(true);
    await page.screenshot({ path: test.info().outputPath('menu-note-390.png') });
    net.broken = false;
    await page.locator('#btnOpenGarageFromTitle').tap();
    await expect(page.locator('#garageModal')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator(NOTE)).toBeHidden();
  });
});
