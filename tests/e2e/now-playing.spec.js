// Ticket 0318: the pause sheet names the era's score ("♪ <title>"), follows a warp, hides with
// MUTE, and never shows in the race HUD or on the garage from the title.
import { test, expect } from '@playwright/test';
import { APP, watchPage, racing, simWait } from './helpers.js';

const LINE = '#nowPlaying';

async function pause(page) {
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => window.__OT.GameState.status)).toBe('PAUSED');
  await expect(page.locator('#btnResumeFromGarage')).toBeVisible({ timeout: 15_000 });
}

for (const vp of [{ width: 1280, height: 720 }, { width: 320, height: 568 }]) {
  test(`pause sheet names the era track, follows a warp, hides with MUTE (${vp.width}x${vp.height})`, async ({ page }) => {
    await page.setViewportSize(vp);
    const problems = watchPage(page);
    await page.goto(`${APP}?debug`);
    await page.waitForFunction(() => window.__OT && window.__OT.save);
    await page.evaluate(() => window.__OT.ready());
    await page.evaluate(() => { if (window.__OT.save().muted) document.getElementById('btnAudioToggle').click(); });
    await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
    await racing(page);
    await expect(page.locator(LINE)).toBeHidden(); // not part of the race HUD
    await page.evaluate(() => { window.__OT.GameState.eraIndex = 0; });
    await pause(page);
    await expect(page.locator(LINE)).toBeVisible();
    await expect(page.locator(LINE)).toHaveText('♪ CLOCK HOLLOW AFTER DARK');
    // One line, whole on screen, at 10 px or more.
    const fit = await page.locator(LINE).evaluate((el) => ({
      size: parseFloat(getComputedStyle(el).fontSize), lines: Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)),
      clipped: el.scrollWidth > el.clientWidth + 1, right: el.getBoundingClientRect().right,
    }));
    expect(fit.size).toBeGreaterThanOrEqual(10);
    expect(fit.lines).toBe(1);
    expect(fit.clipped).toBe(false);
    expect(fit.right).toBeLessThanOrEqual(vp.width);
    // MUTE hides it at once, unmute brings it back.
    await page.keyboard.press('KeyM');
    await expect(page.locator(LINE)).toBeHidden();
    await page.keyboard.press('KeyM');
    await expect(page.locator(LINE)).toBeVisible();
    // MUSIC at 0 in Settings (opened from the sheet) hides it once Settings closes.
    await page.locator('#btnSettingsFromGarage').click();
    await expect(page.locator('#settingsModal')).toBeVisible();
    await page.locator('#setMusic').fill('0');
    await page.locator('#btnSettingsDone').click();
    await expect(page.locator('#settingsModal')).toBeHidden();
    await expect(page.locator('#btnResumeFromGarage')).toBeVisible();
    await expect(page.locator(LINE)).toBeHidden();
    await page.locator('#btnSettingsFromGarage').click();
    await page.locator('#setMusic').fill('70');
    await page.locator('#btnSettingsDone').click();
    await expect(page.locator(LINE)).toBeVisible();
    // Resume, land in 1985: the next pause names that era's track.
    await page.locator('#btnResumeFromGarage').click();
    await expect.poll(() => page.evaluate(() => window.__OT.GameState.status)).toBe('PLAYING');
    await expect(page.locator(LINE)).toBeHidden();
    await page.evaluate(() => { window.__OT.GameState.eraIndex = 1; });
    await simWait(page, 0.2);
    await pause(page);
    await expect(page.locator(LINE)).toHaveText('♪ CEDAR RIDGE REDLINE');
    expect(problems).toEqual([]);
  });
}

test('a muted pause shows no track line', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT && window.__OT.save);
  await page.evaluate(() => window.__OT.ready());
  await page.evaluate(() => { if (!window.__OT.save().muted) document.getElementById('btnAudioToggle').click(); });
  await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
  await racing(page);
  await pause(page);
  await expect(page.locator(LINE)).toBeHidden();
  expect(problems).toEqual([]);
});
