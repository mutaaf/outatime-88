// Battery saver (ticket 0316): on a phone at or below 20% and not charging, FRAME RATE AUTO draws at
// ~30 fps (the 0302 gate), and the first race it caps says "BATTERY LOW — 30 FPS" once, past GO.
// navigator.getBattery is stubbed with a fake BatteryManager the test can drain or plug in.
import { test, expect } from '@playwright/test';
import { APP, watchPage, racing } from './helpers.js';

const KEY = 'outatime_cruisn_88_save_v2';
const NOTICE = 'BATTERY LOW — 30 FPS';

/** Seeds a save and replaces navigator.getBattery (or removes it when `battery` is null). */
function setup(page, { battery, settings = {} }) {
  return page.addInitScript(([k, s, b]) => {
    if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ initials: 'CLD', onboarded: true, settings: s }));
    // Every text the announcer paints, with the race phase and clock at that moment.
    window.__said = [];
    document.addEventListener('DOMContentLoaded', () => {
      const el = document.getElementById('announcerText');
      if (!el) return;
      new MutationObserver(() => {
        const g = window.__OT && window.__OT.GameState;
        window.__said.push({ text: el.textContent, phase: g && g.racePhase, t: g && g.raceTime, status: g && g.status });
      }).observe(el, { childList: true, characterData: true, subtree: true });
    });
    if (b === null) { try { delete Navigator.prototype.getBattery; } catch { /* not there */ } return; }
    const fake = new EventTarget();
    fake.level = b.level;
    fake.charging = b.charging;
    window.__battery = (level, charging) => {
      fake.level = level; fake.charging = charging;
      fake.dispatchEvent(new Event('levelchange'));
      fake.dispatchEvent(new Event('chargingchange'));
    };
    Object.defineProperty(Navigator.prototype, 'getBattery', { configurable: true, value: () => Promise.resolve(fake) });
  }, [KEY, settings, battery]);
}

const gfxReady = (page) => page.waitForFunction(() => window.__OT && window.__OT.gfx && window.__OT.gfx(), null, { timeout: 15_000 });
const capMs = (page) => page.evaluate(() => window.__OT.gfx().capMs);
const notices = (page) => page.evaluate((n) => window.__said.filter((s) => s.text === n), NOTICE);

async function race(page) {
  await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
  await racing(page, { minTime: 0.3 });
}

for (const vp of [{ width: 390, height: 844, touch: true }, { width: 1280, height: 720, touch: false }]) {
  test.describe(`${vp.width}x${vp.height}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.touch });

    test('15%, unplugged, AUTO: capped at 30 and told once, past GO', async ({ page }) => {
      const problems = watchPage(page);
      await setup(page, { battery: { level: 0.15, charging: false } });
      await page.goto(`${APP}?debug`);
      await gfxReady(page);
      await expect.poll(() => capMs(page)).toBeCloseTo(33.33, 1);
      expect(await page.evaluate(() => window.__OT.gfx().battery)).toBe(true);

      await race(page);
      await expect.poll(() => notices(page).then((n) => n.length), { timeout: 20_000 }).toBe(1);
      const [first] = await notices(page);
      expect(first.phase).toBe('RACING'); // never over the 3-2-1 lights
      expect(first.t).toBeGreaterThanOrEqual(1);
      expect(first.status).toBe('PLAYING');
      // Seen on screen (one sync check, while it is the line showing): inside the viewport.
      const box = await (await page.waitForFunction((n) => {
        const el = document.getElementById('announcerMain');
        if (document.getElementById('announcerText').textContent !== n || el.style.opacity !== '1') return false;
        const r = el.getBoundingClientRect();
        return { x: r.x, w: r.width };
      }, NOTICE, { timeout: 5000 })).jsonValue();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.w).toBeLessThanOrEqual(vp.width);

      // A second race this session stays quiet (still capped).
      await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
      await racing(page, { minTime: 2.5 });
      expect((await notices(page)).length).toBe(1);
      expect(await capMs(page)).toBeCloseTo(33.33, 1);

      // Plugging in lifts the cap at once.
      await page.evaluate(() => window.__battery(0.15, true));
      await expect.poll(() => capMs(page)).toBe(0);
      expect(problems).toEqual([]);
    });
  });
}

test('the cap and notice wait for the battery to fall to 20%', async ({ page }) => {
  const problems = watchPage(page);
  await setup(page, { battery: { level: 0.21, charging: false } });
  await page.goto(`${APP}?debug`);
  await gfxReady(page);
  await race(page);
  await racing(page, { minTime: 1.5 });
  expect(await capMs(page)).toBe(0);
  expect((await notices(page)).length).toBe(0);
  await page.evaluate(() => window.__battery(0.2, false));
  await expect.poll(() => capMs(page)).toBeCloseTo(33.33, 1);
  await expect.poll(() => notices(page).then((n) => n.length), { timeout: 20_000 }).toBe(1);
  expect(problems).toEqual([]);
});

for (const [name, battery] of [['charging', { level: 0.1, charging: true }], ['no Battery API', null]]) {
  test(`${name}: AUTO stays uncapped and says nothing`, async ({ page }) => {
    const problems = watchPage(page);
    await setup(page, { battery });
    await page.goto(`${APP}?debug`);
    await gfxReady(page);
    await race(page);
    await racing(page, { minTime: 2 });
    expect(await capMs(page)).toBe(0);
    expect((await notices(page)).length).toBe(0);
    expect(problems).toEqual([]);
  });
}

test("the player's FRAME RATE 30 is kept and no battery notice is shown for it", async ({ page }) => {
  const problems = watchPage(page);
  await setup(page, { battery: { level: 0.1, charging: false }, settings: { fps: '30' } });
  await page.goto(`${APP}?debug`);
  await gfxReady(page);
  await race(page);
  await racing(page, { minTime: 2 });
  expect(await capMs(page)).toBeCloseTo(33.33, 1);
  expect(await page.evaluate(() => window.__OT.gfx().battery)).toBe(false);
  expect((await notices(page)).length).toBe(0);
  // Charging never lifts the player's own cap.
  await page.evaluate(() => window.__battery(0.1, true));
  expect(await capMs(page)).toBeCloseTo(33.33, 1);
  expect(problems).toEqual([]);
});

test('picking FRAME RATE 30 after a low-battery boot: no battery notice in the race', async ({ page }) => {
  const problems = watchPage(page);
  await setup(page, { battery: { level: 0.1, charging: false } });
  await page.goto(`${APP}?debug`);
  await gfxReady(page);
  await expect.poll(() => page.evaluate(() => window.__OT.gfx().battery)).toBe(true);
  await page.locator('#btnOpenSettings').click();
  await page.locator('[data-setting="fps"] [data-value="30"]').click();
  expect(await page.evaluate(() => window.__OT.gfx().battery)).toBe(false);
  await page.locator('#btnSettingsDone').click();
  await race(page);
  await racing(page, { minTime: 3 });
  expect(await capMs(page)).toBeCloseTo(33.33, 1);
  expect((await notices(page)).length).toBe(0);
  expect(problems).toEqual([]);
});
