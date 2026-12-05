// Browser Back / the Android back gesture closes an open title menu instead of leaving the game
// (ticket 0334). A title menu adds one history entry while it is open; Back pops it and closes
// the top layer. Closing a menu any other way takes the entry back out, so Back after that
// leaves the game in one press, as before.
import { test, expect } from '@playwright/test';
import { APP, watchPage } from './helpers.js';

const KEY = 'outatime_cruisn_88_save_v2';
const MENUS = [
  { name: 'EVENTS', opener: '#btnOpenEvents', modal: '#startModal', close: '#btnCloseEvents' },
  { name: 'SETTINGS', opener: '#btnOpenSettings', modal: '#settingsModal', close: '#btnSettingsDone' },
  { name: 'RANKS', opener: '#btnOpenLeaderboard', modal: '#leaderboardModal', close: '#btnCloseLeaderboard' },
  { name: 'RACE FRIENDS', opener: '#btnOpenLive', modal: '#liveRoot', close: '#liveRoot [data-act="close"]' },
];
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const status = (page) => page.evaluate(() => window.__OT.GameState.status);

/** A page with one history entry before the game (so "leaving" lands on about:blank). */
async function open(browser, opts = PHONE) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const problems = watchPage(page);
  await page.addInitScript((k) => { if (location.protocol.startsWith('http')) localStorage.setItem(k, JSON.stringify({ onboarded: true })); }, KEY);
  await page.goto('about:blank');
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT && window.__OT.home() && document.querySelector('#homeHooks')?.childElementCount > 0);
  return { ctx, page, problems };
}

/** Back, and wait for the game to have handled it (popstate is same-document). */
async function back(page) {
  await page.goBack({ waitUntil: 'commit' }).catch(() => {});
}

async function expectOnTitle(page) {
  expect(new URL(page.url()).pathname).toBe('/outatime/');
  expect(await status(page)).toBe('TITLE');
}

async function expectLeaves(page) {
  await back(page);
  await expect.poll(() => page.url(), { message: 'Back from a bare title leaves the game' }).toBe('about:blank');
}

test('Back closes EVENTS, SETTINGS, RANKS and RACE FRIENDS on a phone; a Back on the bare title leaves', async ({ browser }) => {
  const { ctx, page, problems } = await open(browser);
  for (const m of MENUS) {
    await page.locator(m.opener).click();
    await expect(page.locator(m.modal), `${m.name} opens`).toBeVisible({ timeout: 15_000 });
    await back(page);
    await expect(page.locator(m.modal), `${m.name} closes on Back`).toBeHidden();
    await expect(page.locator('#titleScreen')).toBeVisible();
    await expectOnTitle(page);
  }
  await expectLeaves(page);
  expect(problems).toEqual([]);
  await ctx.close();
});

test('closing a menu with its own button takes its history entry back out', async ({ browser }) => {
  const { ctx, page, problems } = await open(browser, { viewport: { width: 1280, height: 720 } });
  for (const m of MENUS) {
    for (let i = 0; i < 2; i++) {
      await page.locator(m.opener).click();
      await expect(page.locator(m.modal)).toBeVisible({ timeout: 15_000 });
      await page.locator(m.close).first().click();
      await expect(page.locator(m.modal), `${m.name} closes by its button`).toBeHidden();
      // The entry is gone: we are back on the game's own entry, not one above it.
      await expect.poll(() => page.evaluate(() => !!(history.state && history.state.otMenu)), { message: `${m.name}: entry removed` }).toBe(false);
    }
  }
  // Escape closes the top menu the same way.
  await page.locator('#btnOpenEvents').click();
  await expect(page.locator('#startModal')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#startModal')).toBeHidden();
  await expect.poll(() => page.evaluate(() => !!(history.state && history.state.otMenu))).toBe(false);
  // Eleven menus opened and closed, and one Back still leaves the game.
  await page.waitForTimeout(200);
  await expectLeaves(page);
  expect(problems).toEqual([]);
  await ctx.close();
});

test('stacked menus: Settings → Racer panel closes one layer per Back', async ({ browser }) => {
  const { ctx, page, problems } = await open(browser);
  await page.locator('#btnOpenSettings').click();
  await expect(page.locator('#settingsModal')).toBeVisible();
  await page.locator('#settingsModal [data-open-racer]').click();
  await expect(page.locator('#racerModal')).toBeVisible({ timeout: 15_000 });
  await back(page);
  await expect(page.locator('#racerModal'), 'the racer panel closes first').toBeHidden();
  await expect(page.locator('#settingsModal'), 'Settings stays open under it').toBeVisible();
  await expectOnTitle(page);
  await back(page);
  await expect(page.locator('#settingsModal')).toBeHidden();
  await expectOnTitle(page);
  await expectLeaves(page);
  expect(problems).toEqual([]);
  await ctx.close();
});

for (const opts of [PHONE, { viewport: { width: 1280, height: 720 } }]) {
  test(`a race started from EVENTS keeps Back = pause, and home + Back leaves (${opts.viewport.width}px)`, async ({ browser }) => {
    const { ctx, page, problems } = await open(browser, opts);
    await page.locator('#btnOpenEvents').click();
    await expect(page.locator('#startModal')).toBeVisible();
    await page.evaluate(() => window.__OT.startRace({ mode: 'INFINITE', quick: true }));
    await expect.poll(() => status(page)).toBe('PLAYING');
    await expect(page.locator('#startModal')).toBeHidden();
    await back(page);
    await expect.poll(() => status(page), { message: 'Back mid-race pauses' }).toBe('PAUSED');
    expect(new URL(page.url()).pathname).toBe('/outatime/');
    await page.locator('#garageModal [data-home]:visible, #settingsModal [data-home]:visible').first().click();
    await expect(page.locator('#titleScreen')).toBeVisible();
    await expectOnTitle(page);
    await page.waitForTimeout(300);
    await expectLeaves(page);
    expect(problems).toEqual([]);
    await ctx.close();
  });
}

test('Garage → RACE (the race code already cached) still gives the race its own entry', async ({ browser }) => {
  const { ctx, page, problems } = await open(browser, { viewport: { width: 1280, height: 720 } });
  for (let i = 0; i < 2; i++) {
    await page.locator('#btnOpenGarageFromTitle').click();
    await expect(page.locator('#garageModal')).toBeVisible();
    await page.locator('#btnResumeFromGarage').click();
    await expect.poll(() => status(page)).toBe('PLAYING');
    await page.waitForTimeout(300); // let any step back land
    await back(page);
    await expect.poll(() => status(page), { message: `race ${i + 1}: Back mid-race pauses` }).toBe('PAUSED');
    expect(new URL(page.url()).pathname).toBe('/outatime/');
    await page.locator('#garageModal [data-home]:visible, #settingsModal [data-home]:visible').first().click();
    await expectOnTitle(page);
    await page.waitForTimeout(300);
  }
  await expectLeaves(page);
  expect(problems).toEqual([]);
  await ctx.close();
});

test('a reload with a menu open leaves no stale menu entry: the next race still pauses on Back', async ({ browser }) => {
  const { ctx, page, problems } = await open(browser, { viewport: { width: 1280, height: 720 } });
  await page.locator('#btnOpenEvents').click();
  await expect(page.locator('#startModal')).toBeVisible();
  await page.reload();
  await page.waitForFunction(() => window.__OT && window.__OT.home() && document.querySelector('#homeHooks')?.childElementCount > 0);
  expect(await page.evaluate(() => !!(history.state && history.state.otMenu))).toBe(false);
  await page.evaluate(() => window.__OT.startRace({ mode: 'INFINITE', quick: true }));
  await expect.poll(() => status(page)).toBe('PLAYING');
  await back(page);
  await expect.poll(() => status(page)).toBe('PAUSED');
  expect(problems).toEqual([]);
  await ctx.close();
});

test('Settings → STEERING & BUTTONS on a phone: Back closes the controls panel, not the game', async ({ browser }) => {
  const { ctx, page, problems } = await open(browser);
  await page.locator('#btnOpenSettings').click();
  await expect(page.locator('#settingsModal')).toBeVisible();
  const opener = page.locator('#btnOpenControls');
  test.skip(!(await opener.isVisible()), 'no controls panel on this device');
  await opener.click();
  await expect(page.locator('#tcPanel')).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(300);
  await back(page);
  await expect(page.locator('#tcPanel')).toHaveCount(0);
  await expectOnTitle(page);
  expect(problems).toEqual([]);
  await ctx.close();
});
