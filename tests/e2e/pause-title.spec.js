// Ticket 0329: the sheet that opens over a paused race is headed PAUSED (and is named "Paused" for
// screen readers); opened from the title it is still THE GARAGE. Restored on close.
import { test, expect } from '@playwright/test';
import { APP, watchPage, racing } from './helpers.js';

const HEAD = '#garageTitle';

async function pause(page) {
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => window.__OT.GameState.status)).toBe('PAUSED');
  await expect(page.locator('#btnResumeFromGarage')).toBeVisible({ timeout: 15_000 });
}

for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }, { width: 320, height: 568 }]) {
  test(`pause sheet says PAUSED, the title's garage says THE GARAGE (${vp.width}x${vp.height})`, async ({ page }) => {
    await page.setViewportSize(vp);
    const problems = watchPage(page);
    await page.goto(`${APP}?debug`);
    await page.evaluate(() => window.__OT.ready());
    await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
    await racing(page);
    // No waiting for late chunks: the very first pause of the session already reads PAUSED.
    await pause(page);
    const dialog = page.locator('#garageModal');
    await expect(page.locator(HEAD)).toHaveText('PAUSED');
    await expect(dialog).toHaveAccessibleName(/^paused$/i);
    // One line, whole on screen, clear of the FLUX BANK box.
    const fit = await page.locator(HEAD).evaluate((el) => {
      const r = el.getBoundingClientRect();
      const bank = document.getElementById('garageCoinsText').closest('.led-box').getBoundingClientRect();
      return { lines: Math.round(r.height / parseFloat(getComputedStyle(el).lineHeight)), right: r.right, left: r.left, bankLeft: bank.left, textRight: (() => { const g = document.createRange(); g.selectNodeContents(el); return g.getBoundingClientRect().right; })() };
    });
    expect(fit.lines).toBe(1);
    expect(fit.left).toBeGreaterThanOrEqual(0);
    expect(fit.right).toBeLessThanOrEqual(vp.width);
    expect(fit.textRight).toBeLessThanOrEqual(fit.bankLeft);

    // Resume and pause again: still PAUSED.
    await page.locator('#btnResumeFromGarage').click();
    await expect.poll(() => page.evaluate(() => window.__OT.GameState.status)).toBe('PLAYING');
    await pause(page);
    await expect(page.locator(HEAD)).toHaveText('PAUSED');

    // Quit to the title and open the garage there: THE GARAGE.
    await page.locator('#garageModal .quit-home').click();
    await expect.poll(() => page.evaluate(() => window.__OT.GameState.status)).toBe('TITLE');
    await page.locator('#btnOpenGarageFromTitle').click();
    await expect(dialog).toBeVisible();
    await expect(page.locator(HEAD)).toHaveText('THE GARAGE');
    await expect(dialog).toHaveAccessibleName(/^garage$/i);
    expect(problems).toEqual([]);
  });
}

test('the first pause reads PAUSED even before the late race chunks arrive', async ({ page }) => {
  // Hold back the restart-race chunk (race-late's last import): the heading must not depend on it.
  await page.route(/\/restart-race-[^/]*\.js/, () => {});
  await page.goto(`${APP}?debug`);
  await page.evaluate(() => window.__OT.ready());
  await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
  await racing(page);
  await pause(page);
  await expect(page.locator(HEAD)).toHaveText('PAUSED');
  await expect(page.locator('#garageModal')).toHaveAccessibleName(/^paused$/i);
});
