// Stretch-break nudge (ticket 0317): after 30 minutes of racing in this tab, the next results card
// says so once, under its actions, with SAVE & REST (home). Race time is GameState.raceTime summed
// in memory as each card opens, so the test "fakes the clock" by setting the race's time before the
// flag. Never in a race, PLAY AGAIN keeps focus, nothing goes to localStorage.
import { test, expect } from '@playwright/test';
import { APP, watchPage } from './helpers.js';

const KEY = 'outatime_cruisn_88_save_v2';

async function boot(page, vp) {
  const problems = watchPage(page);
  await page.setViewportSize(vp);
  await page.addInitScript(([k]) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem(k, JSON.stringify({ onboarded: true, initials: 'CLD' })); } }, [KEY]);
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT?.startRace);
  await page.evaluate(() => window.__OT.ready());
  // The glue rides in the results-focus chunk the results chunk fetches after boot: be sure it is watching.
  await page.waitForFunction(() => performance.getEntriesByType('resource').some((r) => /\/results-focus-[^/]*\.js$/.test(r.name)));
  return problems;
}

/** One race that took `seconds` of race time, ended at the flag. */
async function race(page, seconds, { again = false } = {}) {
  if (again) await page.locator('#btnPlayAgain').click(); // PLAY AGAIN starts the next race
  else await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
  await page.waitForFunction(() => window.__OT.GameState.status === 'PLAYING' || window.__OT.GameState.status === 'COUNTDOWN');
  await page.waitForTimeout(300); // the field is placed, so the finish order has rows
  await expect(page.locator('#breakNudge')).toHaveCount(0); // never in a race or on the grid
  await page.evaluate((s) => {
    const g = window.__OT.GameState;
    g.score = 734210;
    g.raceTime = s;
    g.finishTime = Math.min(s, 102.3);
    window.__OT.finishRun();
  }, seconds);
  await expect(page.locator('#gameOverModal')).toBeVisible();
}

for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`after 30 minutes of racing the results card suggests a break, once (${vp.width}x${vp.height})`, async ({ page }) => {
    const problems = await boot(page, vp);

    // 29 minutes: no line.
    await race(page, 29 * 60);
    await page.waitForTimeout(250);
    await expect(page.locator('#breakNudge')).toHaveCount(0);

    // One more minute: 30:00 in this tab, so this card says it.
    await race(page, 60, { again: true });
    const line = page.locator('#breakNudge [role="status"]');
    await expect(line).toHaveText('30 MIN OF RACING — STRETCH BREAK? YOUR PROGRESS IS SAVED');
    await expect(line).toHaveAttribute('aria-live', 'polite');
    await expect(page.locator('#btnBreakRest')).toBeVisible();
    await expect(page.locator('#btnPlayAgain')).toBeFocused(); // PLAY AGAIN stays the default
    const look = await page.evaluate(() => {
      const el = document.querySelector('#breakNudge [role="status"]');
      const r = el.getBoundingClientRect();
      const btn = document.getElementById('btnBreakRest').getBoundingClientRect();
      return { size: parseFloat(getComputedStyle(el).fontSize), color: getComputedStyle(el).color, left: r.left, right: r.right, btnH: btn.height, inCard: document.querySelector('.results-card').contains(el) };
    });
    expect(look.size).toBeGreaterThanOrEqual(10);
    expect(look.color).toBe('rgb(253, 230, 138)'); // amber-200 on the slate-900 card: ~14:1
    expect(look.left).toBeGreaterThanOrEqual(0);
    expect(look.right).toBeLessThanOrEqual(vp.width);
    expect(look.btnH).toBeGreaterThanOrEqual(44);
    expect(look.inCard).toBe(true);
    await page.locator('#btnBreakRest').scrollIntoViewIfNeeded(); // the phone card scrolls
    await page.screenshot({ path: test.info().outputPath(`break-${vp.width}.png`) });

    // The next card (31 min): the line is gone until another half hour.
    await race(page, 60, { again: true });
    await page.waitForTimeout(250);
    await expect(page.locator('#breakNudge')).toHaveCount(0);

    // Nothing about play time was stored.
    expect(await page.evaluate(() => Object.keys(localStorage).map((k) => k + localStorage.getItem(k)).join('\n'))).not.toMatch(/break|stretch/i);
    expect(problems).toEqual([]);
  });
}

test('SAVE & REST goes home to the title (0317)', async ({ page }) => {
  await boot(page, { width: 1280, height: 720 });
  await race(page, 30 * 60);
  await expect(page.locator('#btnBreakRest')).toBeVisible();
  await page.locator('#btnBreakRest').click();
  await expect(page.locator('#gameOverModal')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.__OT.GameState.status)).toBe('TITLE');
  await expect(page.locator('#breakNudge')).toHaveCount(0);
});
