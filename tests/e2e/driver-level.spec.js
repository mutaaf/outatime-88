// Settings → DRIVER LEVEL (ticket 0388): ROOKIE / DRIVER / PRO set Difficulty, Pace, Start, Rivals (and,
// for ROOKIE, coach tips) in one tap. The level is derived from those keys, never stored: any other mix
// reads CUSTOM. A ROOKIE race is practice (80% pace, relaxed start), so nothing is posted.
import { test, expect } from '@playwright/test';
import { APP, watchPage, racing } from './helpers.js';

const SAVE = 'outatime_cruisn_88_save_v2';
const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}').settings || {}, SAVE);
const level = (page, id) => page.locator(`#setLevel [data-level="${id}"]`);
const seg = (page, key, v) => page.locator(`[data-setting="${key}"] [data-value="${v}"]`);

function seed(page, extra = {}) {
  return page.addInitScript(([k, s]) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem(k, JSON.stringify(s));
  }, [SAVE, { bestScore: 5000, controls: { coachSeen: true }, ...extra }]);
}

test('levels set their keys at once, a single change reads CUSTOM, and a ROOKIE race posts nothing', async ({ page }) => {
  const problems = watchPage(page);
  const posts = [];
  await page.route('**/outatime/api/**', (route) => {
    const req = route.request();
    if (new URL(req.url()).pathname.endsWith('/run')) return route.fulfill({ json: { token: 'tok-1' } });
    if (req.method() === 'POST') { posts.push(req.postDataJSON()); return route.fulfill({ json: { ok: true, rank: { all: 7 } } }); }
    return route.fulfill({ json: { board: 'all', mode: 'ARCADE', day: '2026-12-28', entries: [] } });
  });
  await seed(page, { settings: { difficulty: 'normal', coach: false, nos: 'toggle' } }); // an old save: no pace/rivals/start
  await page.goto(`${APP}?debug`);
  await page.locator('#btnOpenSettings').click();

  // A labelled radio group at the top of the sheet; an old save reads DRIVER.
  const row = page.locator('#setLevel');
  await expect(row).toHaveAttribute('role', 'radiogroup');
  await expect(row).toHaveAccessibleName(/DRIVER LEVEL/);
  await expect(level(page, 'driver')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#setLevelNote')).toContainText('DRIVER');

  await level(page, 'rookie').click();
  await expect(level(page, 'rookie')).toHaveAttribute('aria-checked', 'true');
  await expect(level(page, 'driver')).toHaveAttribute('aria-checked', 'false');
  for (const [k, v] of [['difficulty', 'easy'], ['pace', '80'], ['start', 'relaxed'], ['rivals', 'fair']]) {
    await expect(seg(page, k, v)).toHaveAttribute('aria-pressed', 'true'); // the toggles below follow at once
  }
  await expect(page.locator('#setCoach')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#setLevelNote')).toContainText(/ROOKIE.*leaderboard/);
  expect(await saved(page)).toMatchObject({ difficulty: 'easy', pace: '80', start: 'relaxed', rivals: 'fair', coach: true, nos: 'toggle' });

  // One toggle off the preset → CUSTOM (no radio checked); putting it back restores ROOKIE.
  await seg(page, 'difficulty', 'hard').click();
  await expect(page.locator('#setLevel [aria-checked="true"]')).toHaveCount(0);
  await expect(page.locator('#setLevelNote')).toContainText('CUSTOM');
  await seg(page, 'difficulty', 'easy').click();
  await expect(level(page, 'rookie')).toHaveAttribute('aria-checked', 'true');

  // Arrow keys move through the group like any radio group: → from ROOKIE picks DRIVER.
  await level(page, 'rookie').focus();
  await page.keyboard.press('ArrowRight');
  await expect(level(page, 'driver')).toBeFocused();
  await expect(level(page, 'driver')).toHaveAttribute('aria-checked', 'true');
  const drv = await saved(page);
  expect(drv).toMatchObject({ difficulty: 'normal', pace: '100', rivals: 'pack', coach: true, nos: 'toggle' });
  expect('start' in drv).toBe(false); // unset = TIMED
  await expect(seg(page, 'start', 'timed')).toHaveAttribute('aria-pressed', 'true');

  await level(page, 'pro').click();
  expect(await saved(page)).toMatchObject({ difficulty: 'hard', pace: '100', rivals: 'pack' });
  await expect(seg(page, 'difficulty', 'hard')).toHaveAttribute('aria-pressed', 'true');

  // The pause sheet leads with the controls card, so the row stays on the title's sheet only.
  await page.locator('#btnSettingsDone').click();
  await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
  await racing(page);
  await page.evaluate(() => window.__OT.pause());
  await page.locator('#btnHudSettings').click();
  await expect(page.locator('#settingsModal')).toBeVisible();
  await expect(row).toBeHidden();
  await expect(seg(page, 'difficulty', 'hard')).toBeVisible(); // the single toggles are still there
  await page.locator('#settingsModal [data-home]').click();
  await page.waitForFunction(() => window.__OT.GameState.status === 'TITLE');
  await page.locator('#btnOpenSettings').click();

  // ROOKIE again, then a race: practice, so the results card says NOT POSTED and nothing goes out.
  await level(page, 'rookie').click();
  await page.reload();
  await page.locator('#btnOpenSettings').click();
  await expect(level(page, 'rookie')).toHaveAttribute('aria-checked', 'true'); // derived again after a reload
  await page.locator('#btnSettingsDone').click();
  await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
  await racing(page);
  await expect(page.locator('#hudPace')).toHaveText('Pace 80%'); // the pace took effect, not just the relaxed start
  await page.evaluate(() => { window.__OT.GameState.score = 4321; window.__OT.finishRun(); });
  await expect(page.locator('#endRankText')).toHaveText(/NOT POSTED/);
  await expect(page.locator('#initialsForm')).toBeHidden();
  expect(posts).toHaveLength(0);
  expect(problems).toEqual([]);
});

for (const vp of [{ width: 390, height: 844, touch: true }, { width: 1280, height: 720, touch: false }]) {
  test.describe(`${vp.width}x${vp.height}`, () => {
  test.use({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.touch, isMobile: vp.touch });
  test('the row fits and its targets are large enough', async ({ page }) => {
    const problems = watchPage(page);
    await seed(page);
    await page.goto(`${APP}?debug`);
    await page.locator('#btnOpenSettings').click();
    await expect(level(page, 'driver')).toBeVisible();
    const boxes = await page.$$eval('#setLevel [data-level]', (bs) => bs.map((b) => {
      const r = b.getBoundingClientRect();
      return { l: r.left, r: r.right, w: r.width, h: r.height, fits: b.scrollWidth <= b.clientWidth };
    }));
    expect(boxes).toHaveLength(3);
    for (const b of boxes) {
      expect(b.w).toBeGreaterThanOrEqual(44);
      expect(b.h).toBeGreaterThanOrEqual(44);
      expect(b.l).toBeGreaterThanOrEqual(0);
      expect(b.r).toBeLessThanOrEqual(vp.width);
      expect(b.fits).toBe(true);
    }
    await page.screenshot({ path: test.info().outputPath(`driver-level-${vp.width}.png`) });
    expect(problems).toEqual([]);
  });
  });
}
