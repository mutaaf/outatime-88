// Numbers read the same in every browser language (ticket 0344): the UI is English caps, so an
// Arabic browser still gets Latin digits and a German one comma groups ("1,234", not "1.234").
import { test, expect } from '@playwright/test';
import { APP, watchPage, racing } from './helpers.js';

const KEY = 'outatime_cruisn_88_save_v2';
const LATIN = /^[0-9,]+$/;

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
    await expect(page.locator('#endScoreText')).toHaveText(LATIN);
    expect(errors).toEqual([]);
  });
});

test.describe('de-DE browser', () => {
  test.use({ locale: 'de-DE' });
  test('garage coins group with commas', async ({ page }) => {
    watchPage(page);
    await page.addInitScript((k) => localStorage.setItem(k, JSON.stringify({ initials: 'CLD', onboarded: true, fluxCoins: 1234 })), KEY);
    await page.goto(`${APP}?garage`);
    await expect(page.locator('#garageCoinsText')).toHaveText('⚡ 1,234');
  });
});
