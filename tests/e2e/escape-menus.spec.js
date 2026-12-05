// Escape closes the EVENTS screen and the RACE FRIENDS menu (ticket 0333). It used to fall
// through to main's global key handler and open the Garage sheet on top of them. Escape on a
// bare title still opens the Garage, as before.
import { test, expect } from '@playwright/test';
import { APP, watchPage } from './helpers.js';

const KEY = 'outatime_cruisn_88_save_v2';
const MENUS = [
  { name: 'EVENTS', opener: '#btnOpenEvents', modal: '#startModal' },
  { name: 'RACE FRIENDS', opener: '#btnOpenLive', modal: '#liveRoot' },
];

/** The home flow (src/home.js, lazy) wires the focus scopes; wait for it like a player would. */
const homeReady = (page) => page.waitForFunction(() => document.querySelector('#homeHooks')?.childElementCount > 0);

/** Put focus on `sel` the way a keyboard player gets there: with Tab (Shift+Tab, Tab). */
async function tabTo(page, sel) {
  await page.focus(sel);
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect.poll(() => page.evaluate((s) => document.activeElement === document.querySelector(s), sel)).toBe(true);
}

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  const touch = viewport.width < 500;
  test(`Escape closes EVENTS and RACE FRIENDS without opening the Garage at ${viewport.width}x${viewport.height}`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch });
    const page = await ctx.newPage();
    const problems = watchPage(page);
    await page.addInitScript((k) => localStorage.setItem(k, JSON.stringify({ onboarded: true })), KEY);
    await page.goto(`${APP}?debug`);
    await homeReady(page);
    for (const menu of MENUS) {
      await tabTo(page, menu.opener);
      await page.keyboard.press('Enter');
      await expect(page.locator(menu.modal), `${menu.name} opens`).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator(menu.modal), `${menu.name} closes on Escape`).toBeHidden();
      await expect(page.locator('#garageModal'), `Escape on ${menu.name} must not open the Garage`).toBeHidden();
      expect(await page.evaluate(() => window.__OT.GameState.status)).toBe('TITLE');
      await expect.poll(() => page.evaluate((s) => document.activeElement === document.querySelector(s), menu.opener),
        { message: `${menu.name}: focus goes back to its button` }).toBe(true);
      // One more Escape on the bare title opens the Garage, exactly as before.
      await page.keyboard.press('Escape');
      await expect(page.locator('#garageModal'), 'Escape on the title still opens the Garage').toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator('#garageModal')).toBeHidden();

      // A held Escape: its auto-repeats must not fall through and toggle the Garage.
      await page.locator(menu.opener).click();
      await expect(page.locator(menu.modal)).toBeVisible();
      await page.evaluate(() => {
        window.__garageOpens = 0;
        const g = document.getElementById('garageModal');
        new MutationObserver(() => { if (!g.classList.contains('hidden')) window.__garageOpens++; })
          .observe(g, { attributes: true, attributeFilter: ['class'] });
      });
      await page.keyboard.down('Escape');
      for (let i = 0; i < 4; i++) await page.keyboard.down('Escape'); // repeat: true
      await page.keyboard.up('Escape');
      await expect(page.locator(menu.modal), `${menu.name}: a held Escape closes it`).toBeHidden();
      await expect(page.locator('#garageModal')).toBeHidden();
      expect(await page.evaluate(() => window.__garageOpens), `${menu.name}: a held Escape never opens the Garage`).toBe(0);
    }

    // Escape while typing a room code still closes RACE FRIENDS, not the Garage on top.
    await page.locator('#btnOpenLive').click();
    await page.locator('#liveCodeInput').fill('GM');
    await page.locator('#liveCodeInput').press('Escape');
    await expect(page.locator('#liveRoot')).toBeHidden();
    await expect(page.locator('#garageModal')).toBeHidden();
    expect(problems).toEqual([]);
    await ctx.close();
  });
}
