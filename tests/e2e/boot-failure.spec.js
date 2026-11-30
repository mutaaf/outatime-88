import { test, expect } from '@playwright/test';
import { APP, watchPage, stubApi, stubAds } from './helpers.js';

// Ticket 0312: a game that can't start says so. With JavaScript off the title shows a
// <noscript> sentence; with the scripts blocked or failed, an inline watchdog (index.html)
// shows a RELOAD banner 10 s in unless main's boot set window.__otBooted.

const NOTE = '#bootNote';
const MAIN_JS = /\/outatime\/assets\/index-[^/]+\.js$/;

test.describe('JavaScript off', () => {
  test.use({ javaScriptEnabled: false });

  test('the title says the game needs JavaScript', async ({ page }) => {
    const problems = watchPage(page);
    await page.goto(APP);
    // Playwright's text engine skips <noscript>, so find the sentence by id.
    const msg = page.locator('#noJsNote');
    await expect(msg).toBeVisible();
    await expect(msg).toHaveText('OUTATIME 88 needs JavaScript to run. Turn it on and reload.');
    const box = await msg.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width);
    await expect(page.locator(NOTE)).toBeHidden();
    expect(problems).toEqual([]);
  });
});

test('scripts blocked: the banner shows at 10 s and RELOAD reloads, by click and by keyboard', async ({ page }) => {
  stubApi(page);
  stubAds(page);
  await page.route('**/outatime/assets/*.js', (r) => r.abort());
  await page.clock.install();
  await page.goto(APP);
  const note = page.locator(NOTE);
  await page.clock.fastForward(9000);
  await expect(note).toBeHidden();
  await page.clock.fastForward(1500);
  await expect(note).toBeVisible();
  await expect(note).toHaveAttribute('role', 'alert');
  await expect(note).toContainText('Still loading');
  const btn = note.getByRole('button', { name: 'RELOAD' });
  const box = await btn.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.width).toBeGreaterThanOrEqual(44);
  await expect(page.locator('#noJsNote')).toHaveCount(0); // JS on: <noscript> holds only text

  let nav = page.waitForRequest((r) => r.isNavigationRequest() && r.frame() === page.mainFrame());
  await btn.click();
  await nav;
  await page.waitForLoadState('domcontentloaded');

  // The reloaded page is still blocked; the clock is still fake. Keyboard path this time.
  await page.clock.fastForward(10500);
  await expect(note).toBeVisible();
  nav = page.waitForRequest((r) => r.isNavigationRequest() && r.frame() === page.mainFrame());
  await note.getByRole('button', { name: 'RELOAD' }).focus();
  await page.keyboard.press('Enter');
  await nav;
});

test('a late boot takes the banner down again', async ({ page }) => {
  const problems = watchPage(page);
  let release;
  const held = new Promise((r) => { release = r; });
  await page.route(MAIN_JS, async (r) => { await held; await r.continue(); });
  await page.clock.install();
  await page.goto(APP, { waitUntil: 'commit' });
  await page.locator(NOTE).waitFor({ state: 'attached' });
  await page.clock.fastForward(10500);
  await expect(page.locator(NOTE)).toBeVisible();
  release();
  await page.waitForFunction(() => document.readyState === 'complete');
  // Frames and the watchdog's re-check both run on the (fake) clock.
  await expect.poll(async () => {
    await page.clock.runFor(500);
    return page.evaluate(() => !!window.__otBooted);
  }, { timeout: 20_000 }).toBe(true);
  await page.clock.runFor(1200);
  await expect(page.locator(NOTE)).toBeHidden();
  await expect(page.locator('#btnStartRace')).toBeVisible();
  expect(problems).toEqual([]);
});

test('a hidden tab is not shown the banner until it is in view', async ({ page }) => {
  stubApi(page);
  stubAds(page);
  await page.route('**/outatime/assets/*.js', (r) => r.abort());
  await page.addInitScript(() => {
    window.__hid = true;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__hid });
  });
  await page.clock.install();
  await page.goto(APP);
  await page.clock.fastForward(10_500);
  await page.clock.fastForward(1_000);
  await expect(page.locator(NOTE)).toBeHidden();
  await page.evaluate(() => { window.__hid = false; });
  await page.clock.fastForward(1_000);
  await expect(page.locator(NOTE)).toBeVisible();
});

for (const vp of [
  { name: '1280x720 keyboard', use: { viewport: { width: 1280, height: 720 } } },
  { name: '390x844 touch', use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
]) {
  test.describe(vp.name, () => {
    test.use(vp.use);

    test('a normal boot never shows the banner', async ({ page }) => {
      const problems = watchPage(page);
      // Record whether the banner is ever shown, from the first parse on.
      await page.addInitScript(() => {
        window.__noteShown = false;
        new MutationObserver(() => {
          const n = document.getElementById('bootNote');
          if (n && n.style.display !== 'none') window.__noteShown = true;
        }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] });
      });
      await page.clock.install();
      await page.goto(APP); // resolves on the load event, after main's boot
      await expect.poll(() => page.evaluate(() => window.__otBooted)).toBe(1);
      // Past the watchdog's deadline and two of its re-checks, on the fake clock.
      await page.clock.fastForward(10_500);
      await page.clock.fastForward(2_000);
      await expect(page.locator(NOTE)).toBeHidden();
      expect(await page.evaluate(() => window.__noteShown)).toBe(false);
      await expect(page.locator('#btnStartRace')).toBeVisible();
      await expect(page.locator('#noJsNote')).toHaveCount(0);
      expect(problems).toEqual([]);
    });
  });
}
