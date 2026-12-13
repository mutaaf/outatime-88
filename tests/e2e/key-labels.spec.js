// Ticket 0351: key hints name the letters printed on the keyboard in hand. Bindings stay physical
// codes (KeyW is still the gas on AZERTY, where it is printed Z); Chromium's
// navigator.keyboard.getLayoutMap() supplies the labels, and without it (Firefox, Safari) or when
// it rejects, everything reads W/A/S/D as before.
import { test, expect } from '@playwright/test';
import { APP, watchPage } from './helpers.js';

test.use({ viewport: { width: 1280, height: 720 } });

/** Replaces navigator.keyboard before the game loads: 'azerty' resolves a layout, 'reject' throws, 'absent' has none. */
const stubKeyboard = (page, how) => page.addInitScript((h) => {
  window.__layoutCalls = 0;
  const kb = h === 'absent' ? undefined : {
    getLayoutMap: () => (++window.__layoutCalls, h === 'reject'
      ? Promise.reject(new DOMException('not allowed', 'SecurityError'))
      : Promise.resolve(new Map([['KeyW', 'z'], ['KeyA', 'q'], ['KeyS', 's'], ['KeyD', 'd'], ['KeyQ', 'a'], ['KeyZ', 'w']]))),
  };
  Object.defineProperty(navigator, 'keyboard', { value: kb, configurable: true });
}, how);

const hint = (page) => page.evaluate(() => document.querySelector('#steerHint .hint-keys').textContent);
const keyBtn = (page, id) => page.locator(`[data-key-action="${id}"]`);
const ctl = (page, label) => page.locator(`#pauseControls [data-ctl="${label}"]`);

test('an AZERTY keyboard sees Z Q S D everywhere, and the key printed Z still drives', async ({ page }) => {
  const problems = watchPage(page);
  await stubKeyboard(page, 'azerty');
  await page.goto(`${APP}?debug`);
  await expect.poll(() => hint(page)).toBe('◀ Q / D TO STEER ▶');
  // Every static letter hook still in the page (the coach card's copy is rewritten once a race talks).
  expect(await page.evaluate(() => [...document.querySelectorAll('[data-key-code]')].map((e) => `${e.dataset.keyCode}=${e.textContent}`)))
    .toEqual(expect.arrayContaining(['KeyA=Q', 'KeyD=D']));
  expect(await page.evaluate(() => [...document.querySelectorAll('[data-key-code="KeyW"], [data-key-code="KeyA"]')].every((e) => /^[ZQ]$/.test(e.textContent)))).toBe(true);

  await page.locator('#btnOpenSettings').click();
  await expect(keyBtn(page, 'up')).toHaveText('Z');
  await expect(keyBtn(page, 'left')).toHaveText('Q');
  await expect(keyBtn(page, 'down')).toHaveText('S');
  await expect(keyBtn(page, 'right')).toHaveText('D');
  await expect(keyBtn(page, 'boost')).toHaveText('SPACE');
  await page.locator('#btnSettingsDone').click();

  await page.evaluate(() => window.__OT.startRace());
  await page.waitForFunction(() => window.__OT.GameState.status === 'PLAYING');
  await page.keyboard.down('KeyW'); // the physical key AZERTY prints Z
  await expect.poll(() => page.evaluate(() => window.__OT.InputState.up)).toBe(true);
  await page.keyboard.up('KeyW');
  await page.locator('#btnHudSettings').click();
  await expect(page.locator('#pauseControls')).toBeVisible();
  await expect(ctl(page, 'STEER')).toHaveText('Q D · ← →');
  await expect(ctl(page, 'GAS')).toHaveText('Z · ↑');
  await expect(ctl(page, 'BRAKE')).toHaveText('S · ↓');
  await expect(ctl(page, 'JUMP')).toHaveText('H · E'); // fixed keys AZERTY leaves in place
  expect(problems).toEqual([]);
});

for (const how of ['reject', 'absent']) {
  test(`with getLayoutMap ${how === 'reject' ? 'rejecting' : 'missing'} the keys read W A S D, quietly`, async ({ page }) => {
    const problems = watchPage(page);
    await stubKeyboard(page, how);
    await page.goto(`${APP}?debug`);
    await page.evaluate(() => window.__OT.ready());
    // The loader ran (or, with no API, was never fetched) and any rejection has settled.
    if (how === 'reject') await expect.poll(() => page.evaluate(() => window.__layoutCalls)).toBeGreaterThan(0);
    await page.evaluate(() => new Promise((r) => setTimeout(r, 200)));
    expect(await page.evaluate(() => [...performance.getEntriesByType('resource')].some((e) => /key-layout-/.test(e.name)))).toBe(how === 'reject');
    if (how === 'reject') { // a refusal is retried once, the next time the page is focused
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await expect.poll(() => page.evaluate(() => window.__layoutCalls)).toBe(2);
    }
    await page.locator('#btnOpenSettings').click();
    await expect(keyBtn(page, 'up')).toHaveText('W');
    await expect(keyBtn(page, 'left')).toHaveText('A');
    expect(await hint(page)).toBe('◀ A / D TO STEER ▶');
    expect(problems).toEqual([]);
  });
}
