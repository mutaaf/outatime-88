// Numbers read the same in every browser language (ticket 0344): the UI is English caps, so an
// Arabic browser still gets Latin digits and a German one comma groups ("1,234", not "1.234").
import { test, expect } from '@playwright/test';
import { APP, watchPage, racing } from './helpers.js';

const KEY = 'outatime_cruisn_88_save_v2';

test.describe('ar-EG browser', () => {
  test.use({ locale: 'ar-EG' });
  test('live score plate and results score use Latin digits', async ({ page }) => {
    const errors = watchPage(page);
    await page.addInitScript((k) => localStorage.setItem(k, JSON.stringify({ initials: 'CLD', onboarded: true })), KEY);
    await page.goto(`${APP}?debug`);
    await page.waitForFunction(() => window.__OT?.startRace);
    expect(await page.evaluate(() => (1234).toLocaleString())).not.toBe('1,234'); // the locale really is foreign
    await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
    await racing(page);
    await page.evaluate(() => { window.__OT.GameState.score = 1234567; });
    await expect(page.locator('#hudScore')).toHaveText(/^1,\d{3},\d{3} PTS$/); // still climbing while racing
    await page.evaluate(() => window.__OT.finishRun());
    await expect(page.locator('#gameOverModal')).toBeVisible();
    await expect(page.locator('#endScoreText')).toHaveText(/^1,\d{3},\d{3}$/); // not the static "0"
    expect(errors).toEqual([]);
  });
});

test.describe('de-DE browser', () => {
  test.use({ locale: 'de-DE' });
  test('garage coins and car prices group with commas', async ({ page }) => {
    watchPage(page);
    await page.addInitScript((k) => localStorage.setItem(k, JSON.stringify({ initials: 'CLD', onboarded: true, fluxCoins: 1234 })), KEY);
    await page.goto(`${APP}?garage`);
    await expect(page.locator('#garageCoinsText')).toHaveText('⚡ 1,234');
    // A coin-priced car: its BUY / NEED button names a price over 1,000 the English way.
    await page.locator('.garage-primary').waitFor();
    const PRICE = /⚡ \d{1,3}[.,]\d{3}$/; // e.g. GRID CYCLE's 1,600 (a German browser would write 1.600)
    for (let i = 0; i < 20 && !PRICE.test(await page.locator('.garage-primary').textContent()); i++) await page.keyboard.press('ArrowRight');
    await expect(page.locator('.garage-primary')).toHaveText(/⚡ \d{1,3},\d{3}$/);
  });
});
