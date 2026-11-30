// Two tabs, one save (ticket 0314): a second open tab folds the other tab's progress in instead of
// overwriting it with its stale copy, and a save that lands mid-race waits for the race to end.
import { test, expect } from '@playwright/test';
import { APP, watchPage } from './helpers.js';

const KEY = 'outatime_cruisn_88_save_v2';
const stored = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);

/** Booted with ?debug and the racer-ui chunk (which starts the save sync) in and run. */
async function open(context, problems) {
  const page = await context.newPage();
  const seen = watchPage(page);
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT?.startRace && window.__otSaveSync); // the listener is in
  // Counts storage events on the save key; added after the sync's own listener, so it runs after it.
  await page.evaluate((k) => { window.__saveEvents = 0; addEventListener('storage', (e) => { if (e.key === k) window.__saveEvents++; }); }, KEY);
  problems.push(seen);
  return page;
}

async function finishRace(page, score) {
  await page.evaluate(() => window.__OT.ready());
  await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
  await page.waitForFunction(() => window.__OT.GameState.status === 'PLAYING');
  await page.evaluate(() => new Promise((r) => setTimeout(r, 300))); // a finish order exists (LESSONS 2026-11-20)
  await page.evaluate((s) => { window.__OT.GameState.score = s; window.__OT.finishRun(); }, score);
  await expect(page.locator('#gameOverModal')).toBeVisible();
}

for (const vp of [{ width: 1280, height: 720, touch: false }, { width: 390, height: 844, touch: true }]) {
  test(`a second tab never erases the first tab's progress (${vp.width}x${vp.height})`, async ({ browser }) => {
    test.slow(); // two pages and two races on one runner
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.touch, isMobile: vp.touch });
    const lists = [];
    const a = await open(context, lists);
    const b = await open(context, lists);
    const before = await b.evaluate(() => JSON.parse(JSON.stringify(window.__OT.save())));
    expect(before.career.races).toBe(0);

    // 1 · Tab A finishes a race; tab B, idle on the title, reads A's progress without a reload.
    await finishRace(a, 734210); // a score that unlocks no car (LESSONS 2026-11-20)
    const afterA = await stored(a);
    expect(afterA.bestScore).toBe(734210);
    expect(afterA.career.races).toBe(1);
    await expect.poll(() => b.evaluate(() => window.__OT.save().bestScore)).toBe(734210);
    const bNow = await b.evaluate(() => JSON.parse(JSON.stringify(window.__OT.save())));
    expect(bNow.career.races).toBe(1);
    expect(bNow.progress).toEqual(afterA.progress);
    expect(bNow.fluxCoins).toBe(afterA.fluxCoins);
    await expect(b.locator('#titleTotalWarps')).toHaveText(`⚡ ${afterA.fluxCoins}`);
    await expect(b.locator('#titleBestScore')).toHaveText((734210).toLocaleString('en-US'));
    await b.screenshot({ path: test.info().outputPath(`two-tabs-title-${vp.width}.png`) });

    // 2 · B races. A stores more coins mid-race: B's live race keeps its own save in memory, but
    //     B's mid-race saves (a mission reward) store both, and the results save folds A's in.
    await b.evaluate(() => window.__OT.ready());
    await b.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
    await b.waitForFunction(() => window.__OT.GameState.racePhase === 'RACING');
    const raceStart = await b.evaluate(() => window.__OT.save().fluxCoins);
    const seen = await b.evaluate(() => window.__saveEvents);
    await a.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k)); s.fluxCoins += 1000; s.career.takedowns += 5; localStorage.setItem(k, JSON.stringify(s)); }, KEY);
    await b.waitForFunction((n) => window.__saveEvents > n, seen); // the storage event is in
    expect(await b.evaluate(() => window.__OT.save().fluxCoins)).toBe(raceStart);
    const reward = await b.evaluate(() => { const m = window.__OT.GameState.missions[0]; window.__OT.mission(m.type, m.target); return m.reward; });
    expect(await b.evaluate(() => window.__OT.save().fluxCoins)).toBe(raceStart + reward); // live race untouched
    expect((await stored(a)).fluxCoins).toBe(raceStart + reward + 1000); // nothing lost in storage
    await b.evaluate(() => { window.__OT.GameState.score = 1000; window.__OT.finishRun(); });
    await expect(b.locator('#gameOverModal')).toBeVisible();
    const merged = await stored(b);
    const bMem = await b.evaluate(() => JSON.parse(JSON.stringify(window.__OT.save())));
    expect(bMem.fluxCoins).toBe(merged.fluxCoins);
    expect(merged.fluxCoins).toBeGreaterThanOrEqual(raceStart + reward + 1000);
    expect(merged.career.races).toBe(2);
    expect(merged.career.takedowns).toBeGreaterThanOrEqual(afterA.career.takedowns + 5);
    expect(merged.bestScore).toBe(734210); // B's lower score never lowers A's best
    expect(merged.progress).toMatchObject(afterA.progress);
    await b.screenshot({ path: test.info().outputPath(`two-tabs-results-${vp.width}.png`) });

    // 3 · A deleted or junk value from another tab leaves B's save as it is.
    const keep = await b.evaluate(() => JSON.stringify(window.__OT.save()));
    const seen2 = await b.evaluate(() => window.__saveEvents);
    await a.evaluate((k) => { localStorage.setItem(k, '{not json'); localStorage.setItem(k, 'null'); localStorage.setItem(k, '{"fluxCoins":"lots"}'); localStorage.removeItem(k); }, KEY);
    await b.waitForFunction((n) => window.__saveEvents >= n + 4, seen2);
    expect(await b.evaluate(() => JSON.stringify(window.__OT.save()))).toBe(keep);

    for (const p of lists) expect(p).toEqual([]);
    await context.close();
  });
}
