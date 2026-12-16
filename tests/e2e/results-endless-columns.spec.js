// Endless results use both columns (ticket 0360): on the two-column card the finish order is empty
// in Endless, so the missions, goals and power-up shop move under the headline on the left instead
// of stacking the right column ~700 px tall. One-column cards (phones, narrow windows) and Arcade keep them
// on the right. PLAY AGAIN reach at these sizes is covered by results-wide-reach.spec.js.
import { test, expect } from '@playwright/test';
import { APP, watchPage } from './helpers.js';

const KEY = 'outatime_cruisn_88_save_v2';

async function results(page, vp, mode) {
  const problems = watchPage(page);
  await page.setViewportSize(vp);
  await page.addInitScript((k) => localStorage.setItem(k, JSON.stringify({ onboarded: true })), KEY);
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT?.startRace);
  await page.evaluate(() => window.__OT.ready());
  await page.evaluate((m) => window.__OT.startRace({ mode: m }), mode);
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.__OT.GameState.score = 734210; window.__OT.finishRun(); });
  await expect(page.locator('#gameOverModal')).toBeVisible();
  // Endless fills its goals and shop from lazy chunks; Arcade shows the finish order instead.
  if (mode === 'INFINITE') { await expect(page.locator('#endGoals li').first()).toBeAttached(); await expect(page.locator('#endShop')).toBeVisible(); }
  else await expect(page.locator('#endPodium li').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return problems;
}

/** Where the goals and missions live, and how much of each column is blank. */
const layout = (page) => page.evaluate(() => {
  const col = (el) => el && (el.closest('.res-left') ? 'left' : el.closest('.res-right') ? 'right' : '?');
  const card = document.querySelector('#gameOverModal .results-card').getBoundingClientRect();
  const filled = (sel) => {
    let top = Infinity, bottom = -Infinity;
    for (const el of document.querySelector(sel).children) {
      const r = el.getBoundingClientRect();
      if (!r.height || getComputedStyle(el).display === 'none') continue;
      top = Math.min(top, r.top); bottom = Math.max(bottom, r.bottom);
    }
    return bottom > top ? bottom - top : 0;
  };
  return {
    goals: col(document.getElementById('endGoals')), missions: col(document.getElementById('endMissions')), shop: col(document.getElementById('endShop')),
    goalsShown: !document.getElementById('endGoals').classList.contains('hidden'),
    cardH: card.height, left: filled('#gameOverModal .res-left'), right: filled('#gameOverModal .res-right'),
    rightH: document.querySelector('#gameOverModal .res-right').getBoundingClientRect().height,
  };
});

for (const vp of [{ width: 1280, height: 720 }, { width: 1366, height: 600 }]) {
  test(`Endless results at ${vp.width}x${vp.height}: goals, missions and shop on the left, no column mostly blank`, async ({ page }) => {
    const problems = await results(page, vp, 'INFINITE');
    const l = await layout(page);
    expect(l.goalsShown).toBe(true);
    expect(l.goals).toBe('left');
    expect(l.missions).toBe('left');
    expect(l.shop).toBe('left');
    // Neither column is more than 40% blank (the left one was ~75% blank before 0360).
    expect(1 - l.left / l.cardH, 'left column blank share').toBeLessThanOrEqual(0.4);
    expect(1 - l.right / l.cardH, 'right column blank share').toBeLessThanOrEqual(0.4);
    // Selectors and labels are unchanged.
    await expect(page.locator('#endGoals')).toHaveAttribute('aria-label', 'Endless goals');
    await expect(page.locator('#endMissions')).toHaveAttribute('aria-label', 'Missions');
    expect(problems).toEqual([]);
  });
}

for (const vp of [{ width: 390, height: 844 }, { width: 740, height: 560 }]) {
  test(`one-column Endless results at ${vp.width}x${vp.height} keep goals, missions and shop on the right`, async ({ page }) => {
    const problems = await results(page, vp, 'INFINITE');
    const l = await layout(page);
    expect([l.goals, l.missions, l.shop]).toEqual(['right', 'right', 'right']);
    // Order unchanged: missions, then goals, then the power-up shop.
    expect(await page.evaluate(() => [...document.querySelector('#gameOverModal .res-right').children].map((e) => e.id).filter((id) => ['endMissions', 'endGoals', 'endShop'].includes(id))))
      .toEqual(['endMissions', 'endGoals', 'endShop']);
    await expect(page.locator('#endShop + #btnBonusAd')).toBeAttached();
    expect(problems).toEqual([]);
  });
}

test('Arcade results on the two-column card keep missions on the right', async ({ page }) => {
  const problems = await results(page, { width: 1280, height: 720 }, 'ARCADE');
  const l = await layout(page);
  expect([l.goals, l.missions]).toEqual(['right', 'right']);
  expect(problems).toEqual([]);
});

test('an Arcade race after an Endless run puts the lists back on the right', async ({ page }) => {
  const problems = await results(page, { width: 1280, height: 720 }, 'INFINITE');
  expect((await layout(page)).missions).toBe('left');
  await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.__OT.GameState.score = 734210; window.__OT.finishRun(); });
  await expect(page.locator('#endPodium li').first()).toBeVisible();
  const l = await layout(page);
  expect([l.goals, l.missions, l.shop]).toEqual(['right', 'right', 'right']);
  await expect(page.locator('#endShop + #btnBonusAd')).toBeAttached();
  expect(problems).toEqual([]);
});
