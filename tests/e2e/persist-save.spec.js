// Keep the save (ticket 0336): the first tap on a finished race's results card asks the browser,
// once per install, to keep site data; never at boot; the stats sheet says what it answered.
import { test, expect } from '@playwright/test';
import { APP, watchPage } from './helpers.js';

const KEY = 'outatime_cruisn_88_save_v2';

/** A stubbed StorageManager that counts persist() calls; `mode`: 'true' | 'false' | 'reject' | 'absent'. */
function stubStorage(page, mode) {
  return page.addInitScript(([key, m]) => {
    window.__persistCalls = 0;
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem(key, JSON.stringify({ onboarded: true, bestScore: 1 }));
    }
    const fake = m === 'absent' ? undefined : {
      persisted: async () => false,
      persist: () => { window.__persistCalls++; return m === 'reject' ? Promise.reject(new Error('nope')) : Promise.resolve(m === 'true'); },
      estimate: async () => ({ usage: 0, quota: 1e9 }),
    };
    Object.defineProperty(Navigator.prototype, 'storage', { configurable: true, get: () => fake });
  }, [KEY, mode]);
}

async function finishAndLeave(page) {
  await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
  await page.evaluate(() => { window.__OT.GameState.score = 1234; window.__OT.finishRun(); });
  await expect(page.locator('#gameOverModal')).toBeVisible();
  await page.locator('#btnHomeFromEnd').click();
  await page.waitForFunction(() => window.__OT.GameState.status === 'TITLE');
}

const calls = (page) => page.evaluate(() => window.__persistCalls);
const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}').storagePersist, key);

async function persistLineText(page) {
  await page.locator('#btnOpenSettings').click();
  await expect(page.locator('#settingsModal')).toBeVisible();
  await expect(page.locator('#statsList dd')).toHaveCount(5);
  return page.locator('#statsPersist');
}

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`granted: one call after the first race, none at boot, stats say SAVE PROTECTED (${viewport.width}x${viewport.height})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const problems = watchPage(page);
    await stubStorage(page, 'true');
    await page.goto(`${APP}?debug`);
    await page.waitForFunction(() => window.__OT && window.__OT.GameState.status === 'TITLE');

    // The title, and a tap around it, never asks: only a finished race's card does.
    await expect(await persistLineText(page)).toBeHidden();
    await page.locator('#btnSettingsDone').click();
    expect(await calls(page)).toBe(0);

    await finishAndLeave(page);
    await expect.poll(() => calls(page)).toBe(1);
    await expect.poll(() => stored(page, KEY)).toBe('granted');

    // A second race, and a reload, never ask again.
    await finishAndLeave(page);
    expect(await calls(page)).toBe(1);
    await page.reload();
    await page.waitForFunction(() => window.__OT && window.__OT.GameState.status === 'TITLE');
    await finishAndLeave(page);
    expect(await calls(page)).toBe(0); // the counter restarts with the page; the save remembers

    const line = await persistLineText(page);
    await line.scrollIntoViewIfNeeded();
    await expect(line).toHaveText('SAVE PROTECTED');
    await expect(line).toHaveAttribute('data-status', 'on');
    const box = await line.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(24);
    expect(await line.evaluate((el) => el.getBoundingClientRect().right <= document.getElementById('setStats').getBoundingClientRect().right + 0.5)).toBe(true);
    await page.locator('#setStats').screenshot({ path: test.info().outputPath(`persist-${viewport.width}.png`) });
    expect(problems).toEqual([]);
  });
}

test('denied: the stats sheet says the save may be cleared', async ({ page }) => {
  const problems = watchPage(page);
  await stubStorage(page, 'false');
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT && window.__OT.GameState.status === 'TITLE');
  await finishAndLeave(page);
  await expect.poll(() => stored(page, KEY)).toBe('denied');
  const line = await persistLineText(page);
  await expect(line).toHaveText('SAVE MAY BE CLEARED BY THE BROWSER');
  expect(problems).toEqual([]);
});

for (const mode of ['reject', 'absent']) {
  test(`${mode}: no console error, no stats line, play goes on`, async ({ page }) => {
    const problems = watchPage(page);
    await stubStorage(page, mode);
    await page.goto(`${APP}?debug`);
    await page.waitForFunction(() => window.__OT && window.__OT.GameState.status === 'TITLE');
    await finishAndLeave(page);
    await expect.poll(() => stored(page, KEY)).toBe(mode === 'reject' ? 'error' : 'unsupported');
    await expect(await persistLineText(page)).toBeHidden();
    expect(problems).toEqual([]);
  });
}
