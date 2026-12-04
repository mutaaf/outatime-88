// Settings → RACE → PACE (ticket 0332): 100% by default; 80% or 60% slows a solo race's clock for
// players who need more time. The 1/120 s sim step never changes, only how much wall time feeds it.
// A run that stepped below 100% is practice: the results card says so and nothing is posted. Live
// rooms, TV mode and the daily always run at 100%.
import { test, expect } from '@playwright/test';
import { APP, HUD_PANELS, watchPage, racing } from './helpers.js';

const SAVE = 'outatime_cruisn_88_save_v2';
const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), SAVE);

/** Seeds the save once per test (a reload keeps what the page wrote since). */
function seed(page, extra = {}) {
  return page.addInitScript(([k, s]) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem(k, JSON.stringify(s));
  }, [SAVE, { bestScore: 5000, controls: { coachSeen: true }, ...extra }]);
}

/** Race seconds per wall second over ~1.5 s of play. A starved runner only makes it smaller. */
const clockRate = (page) => page.evaluate(() => new Promise((done) => {
  const g = window.__OT.GameState;
  const t0 = g.raceTime, w0 = performance.now();
  setTimeout(() => done((g.raceTime - t0) / ((performance.now() - w0) / 1000)), 1500);
}));

/** The leaderboard API, recording every score POST. */
async function mockApi(page) {
  const posts = [];
  await page.route('**/outatime/api/**', (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.pathname.endsWith('/run')) return route.fulfill({ json: { token: 'tok-1' } });
    if (req.method() === 'POST') { posts.push(req.postDataJSON()); return route.fulfill({ json: { ok: true, rank: { all: 7, daily: 2 } } }); }
    return route.fulfill({ json: { board: 'all', mode: 'ARCADE', day: '2026-12-04', entries: [] } });
  });
  return posts;
}

test('PACE 60% survives a reload, slows a solo race and shows the chip; the daily ignores it', async ({ page }) => {
  const problems = watchPage(page);
  await seed(page, { settings: { difficulty: 'normal', coach: true } }); // a save from before 0332: no pace key
  await page.goto(`${APP}?debug`);

  await page.locator('#btnOpenSettings').click();
  const full = page.locator('[data-setting="pace"] [data-value="100"]');
  const sixty = page.locator('[data-setting="pace"] [data-value="60"]');
  await expect(full).toHaveAttribute('aria-pressed', 'true');
  await expect(sixty).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#setPaceNote')).toContainText(/daily/i);
  await expect(page.locator('#setPaceNote')).toContainText(/live/i);
  await sixty.click();
  await expect(sixty).toHaveAttribute('aria-pressed', 'true');
  expect((await saved(page)).settings.pace).toBe('60');

  await page.reload();
  await page.locator('#btnOpenSettings').click();
  await expect(sixty).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#btnSettingsDone').click();

  // An Endless race at 60%: the race clock runs at most ~60% of the wall clock, and the chip says so.
  await page.evaluate(() => window.__OT.startRace());
  await racing(page);
  await expect(page.locator('#hudPace')).toBeVisible();
  await expect(page.locator('#hudPace')).toHaveText('Pace 60%');
  const rate = await clockRate(page);
  expect(rate).toBeGreaterThan(0);
  expect(rate).toBeLessThan(0.66);

  // The daily is seeded and shared: it runs at 100% whatever the setting says.
  await page.evaluate(() => window.__OT.pause());
  await page.evaluate(() => window.__OT.startRace({ daily: true }));
  await expect.poll(() => page.evaluate(() => Boolean(window.__OT.GameState.daily))).toBe(true);
  await racing(page);
  await expect(page.locator('#hudPace')).toBeHidden();
  expect((await saved(page)).settings.pace).toBe('60'); // the setting itself is untouched
  expect(problems).toEqual([]);
});

test('a run below 100% says PRACTICE PACE and posts nothing; 100% and the daily still post', async ({ page }) => {
  const problems = watchPage(page);
  const posts = await mockApi(page);
  await seed(page, { settings: { pace: '80' } }); // no initials yet: a 100% run would ask for them
  await page.goto(`${APP}?debug`);

  await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
  await racing(page);
  await expect(page.locator('#hudPace')).toHaveText('Pace 80%');
  await page.evaluate(() => { window.__OT.GameState.score = 4321; window.__OT.finishRun(); });
  await expect(page.locator('#endRankText')).toHaveText('PRACTICE PACE — NOT POSTED');
  await expect(page.locator('#initialsForm')).toBeHidden();

  // The daily at the same setting is a 100% run, so it posts.
  await page.locator('#btnPlayAgain').click();
  await page.evaluate(() => window.__OT.startRace({ daily: true }));
  await expect.poll(() => page.evaluate(() => Boolean(window.__OT.GameState.daily))).toBe(true);
  await racing(page);
  await page.evaluate(() => { window.__OT.GameState.score = 2222; window.__OT.finishRun(); });
  await expect(page.locator('#initialsForm')).toBeVisible(); // the form a practice run never offered
  await page.locator('#initialsInput').fill('cld');
  await page.locator('#btnSubmitScore').click();
  await expect(page.locator('#endRankText')).toContainText('ALL-TIME');
  expect(posts).toHaveLength(1);
  expect(posts[0]).toMatchObject({ score: 2222, mode: 'DAILY' });

  // Back to 100%: a campaign race posts as before.
  await page.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k)); s.settings.pace = '100'; localStorage.setItem(k, JSON.stringify(s)); }, SAVE);
  await page.reload();
  await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
  await racing(page);
  await expect(page.locator('#hudPace')).toBeHidden();
  await page.evaluate(() => { window.__OT.GameState.score = 1234; window.__OT.finishRun(); });
  await expect(page.locator('#endRankText')).toContainText('ALL-TIME');
  expect(posts).toHaveLength(2);
  expect(posts[1]).toMatchObject({ score: 1234, mode: 'ARCADE' });
  expect(posts.map((p) => p.score)).not.toContain(4321);
  expect(problems).toEqual([]);
});

// The ticket's two sizes, plus the tight ones: 320 portrait, 568x320 landscape and LARGE HUD at 390.
for (const vp of [{ width: 390, height: 844, touch: true }, { width: 1280, height: 720, touch: false }, { width: 320, height: 568, touch: true },
  { width: 568, height: 320, touch: true }, { width: 390, height: 844, touch: true, hud: 'large' }]) {
  test.describe(`${vp.width}x${vp.height}${vp.hud ? ` ${vp.hud} HUD` : ''}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.touch, isMobile: vp.touch });

    test('the pace chip sits in the time block, readable, clear of every other HUD panel', async ({ page }) => {
      const problems = watchPage(page);
      await seed(page, { settings: { pace: '80', hud: vp.hud || 'normal' } });
      await page.goto(`${APP}?debug`);
      await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
      await racing(page);
      const chip = page.locator('#hudPace');
      await expect(chip).toHaveText('Pace 80%'); // "Pace" is for screen readers only
      const geo = await page.evaluate((panels) => {
        const el = document.getElementById('hudPace');
        const r = el.getBoundingClientRect();
        const box = (id) => document.querySelector(id).getBoundingClientRect();
        const t = box('#hudTimes');
        const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        return {
          size: parseFloat(getComputedStyle(el).fontSize),
          inside: r.left >= t.left - 0.5 && r.right <= t.right + 0.5 && r.top >= t.top - 0.5 && r.bottom <= t.bottom + 0.5,
          onScreen: r.left >= 0 && r.right <= innerWidth && r.width > 0,
          overlaps: panels.filter((p) => p !== '#hudTimes' && document.querySelector(p).getClientRects().length && hit(r, box(p))),
          overlapsTime: hit(r, box('#hudTime')),
          // The chip widens the time block: the block itself must stay clear of its neighbours too.
          blockOverlaps: panels.filter((p) => p !== '#hudTimes' && document.querySelector(p).getClientRects().length && hit(t, box(p))),
        };
      }, HUD_PANELS);
      expect(geo.size).toBeGreaterThanOrEqual(10);
      expect(geo.inside).toBe(true);
      expect(geo.onScreen).toBe(true);
      expect(geo.overlaps).toEqual([]);
      expect(geo.overlapsTime).toBe(false);
      expect(geo.blockOverlaps).toEqual([]);
      expect(problems).toEqual([]);
    });
  });
}
