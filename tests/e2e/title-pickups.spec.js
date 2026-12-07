// Ticket 0342: the title's pickups are track items, so 0192's keep-out (bodies only) never covered
// them and a coin grew to 120-300 px over the hero car. Now none is drawn nearer than TITLE_GAP
// (3000) ahead. Each test rolls the title road to just before a real pickup and watches it come in
// all the way past the hero car (a few seconds, not a 30 s wait for one to show up by chance).
import { test, expect } from '@playwright/test';
import { APP, watchPage } from './helpers.js';

/** Jump the title road so the next pickup is `lead` Z ahead of the hero car; returns its Z. */
const toNextPickup = (page, lead) => page.evaluate((lead) => {
  const OT = window.__OT, g = OT.GameState, tr = OT.track();
  const pz = g.trackPos + 1250; // ROAD_CFG.playerZOffset
  for (let i = Math.floor((pz + lead) / 200) + 1; i < tr.end - 40; i++) {
    const seg = tr.seg(i);
    if (seg && seg.items.some((it) => /^(HW_COIN|PLUTONIUM|REPAIR_WRENCH|NOS_CAN|MAGNET|SHIELD|DOUBLER)$/.test(it.type) && !it.collected)) {
      g.trackPos = i * 200 - 1250 - lead;
      return i * 200;
    }
  }
  return null;
}, lead);

for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`title pickups stay small and clear of the hero car at ${vp.width}x${vp.height}`, async ({ page }, info) => {
    const problems = watchPage(page);
    await page.setViewportSize(vp);
    await page.goto(`${APP}?debug`);
    await page.waitForFunction(() => window.__OT && window.__OT.home() && window.__OT.pickupArt(), null, { timeout: 20000 });
    for (let round = 0; round < 2; round++) {
      await page.evaluate(() => { window.__OT.pickupArt().iconMax = 0; });
      const z = await toNextPickup(page, 6500);
      expect(z, 'a pickup ahead on the title road').not.toBeNull();
      // Watch it from 6500 ahead (drawn, small) until it is behind the camera.
      await page.waitForFunction((z) => window.__OT.GameState.trackPos > z, z, { timeout: 15000 });
      const s = await page.evaluate(() => ({ icon: window.__OT.pickupArt().iconMax, status: window.__OT.GameState.status }));
      expect(s.status).toBe('TITLE');
      expect(s.icon, 'drawn while far down the road').toBeGreaterThan(0);
      expect(s.icon, `largest pickup drawn (view px), round ${round}`).toBeLessThanOrEqual(80);
    }
    await info.attach(`title-pickups-${vp.width}x${vp.height}`, { body: await page.screenshot(), contentType: 'image/png' });
    expect(problems).toEqual([]);
  });
}

// The 3D view's prop pass places no title pickup inside the gap, and still places it further out
// (stats.titleNear: running minimum of the placed ones' Z ahead of the hero car).
test('3D title places no pickup inside the hero car gap', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto(`${APP}?debug&view=3d`);
  await page.waitForFunction(() => { const v = window.__OT && window.__OT.view(); return v && v.stats && v.stats.frames > 3; }, null, { timeout: 20000 });
  await page.evaluate(() => { window.__OT.view().stats.titleNear = 1e9; });
  const z = await toNextPickup(page, 6500);
  expect(z).not.toBeNull();
  await page.waitForFunction((z) => window.__OT.GameState.trackPos > z, z, { timeout: 30000 });
  const st = await page.evaluate(() => ({ near: window.__OT.view().stats.titleNear, status: window.__OT.GameState.status, mode: window.__OT.view().mode }));
  expect(st.mode).toBe('3d');
  expect(st.status).toBe('TITLE');
  expect(st.near, 'placed while far down the road').toBeLessThan(1e9);
  expect(st.near).toBeGreaterThanOrEqual(2999);
  expect(problems).toEqual([]);
});
