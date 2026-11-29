// Ticket 0310: LOOK BACK on the keyboard (hold L, rebindable) and the gamepad (hold the right-stick
// click). While held InputState.lookBack is on and the 2D road shows the rear-view mirror; letting
// go, a blur or a pause clears it. The mirror's chunk loads on the first press, not at startup.
import { test, expect } from '@playwright/test';
import { APP, watchPage, racing, nextFrames } from './helpers.js';

const SAVE_KEY = 'outatime_cruisn_88_save_v2';
const RS = 11;
const look = (page) => page.evaluate(() => window.__OT.InputState.lookBack);
const mirror = (page) => page.locator('#lookMirror');
const chunkLoaded = (page) => page.evaluate(() => performance.getEntriesByType('resource').some((e) => /\/look-back-[^/]*\.js/.test(e.name)));

async function race(page, query = '') {
  await page.goto(`${APP}?debug${query}`);
  await page.evaluate(() => window.__OT.ready());
  await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
  await racing(page);
  expect(await page.evaluate(() => window.__OT.view().mode)).toBe('2d');
}

/** A connected standard pad; `window.__btn(i, down)` holds or lets go of a button. */
const fakePad = (page, settings = {}) => page.addInitScript(([key, s]) => {
  localStorage.setItem(key, JSON.stringify({ bestScore: 5000, controls: { coachSeen: true }, settings: s }));
  const pad = { id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  navigator.getGamepads = () => [pad];
  window.__btn = (i, down) => { pad.buttons[i] = { pressed: down, value: down ? 1 : 0 }; };
}, [SAVE_KEY, settings]);

for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test.describe(`keyboard ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });

    test('hold L: the mirror shows; release, blur and a pause clear it', async ({ page }) => {
      const problems = watchPage(page);
      await race(page);
      expect(await chunkLoaded(page), 'the mirror chunk waits for the first press').toBe(false);
      expect(await look(page)).toBe(false);

      await page.keyboard.down('KeyL');
      await expect.poll(() => look(page)).toBe(true);
      await expect(mirror(page)).toBeVisible();
      await nextFrames(page, 3);
      // The mirror is drawn (the road and its sky are not a blank canvas) and sits on screen, clear of the HUD header.
      const drawn = await mirror(page).evaluate((c) => {
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let lit = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 30) lit++;
        return lit / (d.length / 4);
      });
      expect(drawn).toBeGreaterThan(0.2);
      const box = await mirror(page).boundingBox();
      const header = await page.locator('header').boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
      expect(box.y).toBeGreaterThanOrEqual(header.y + header.height);
      await page.screenshot({ path: `test-results/look-back-${vp.width}.png` });
      await page.keyboard.up('KeyL');
      await expect.poll(() => look(page)).toBe(false);
      await expect(mirror(page)).toBeHidden();

      // A blur (it pauses the race) drops a held key, whose keyup never comes; the resume starts clear.
      await page.keyboard.down('KeyL');
      await expect.poll(() => look(page)).toBe(true);
      await page.evaluate(() => window.dispatchEvent(new Event('blur')));
      await expect.poll(() => look(page)).toBe(false);
      await expect(mirror(page)).toBeHidden();
      expect(await page.evaluate(() => window.__OT.InputState.lookKey)).toBe(false);
      await expect.poll(() => page.evaluate(() => window.__OT.GameState.status)).toBe('PAUSED');
      await page.locator('#btnSettingsDone').click();
      await page.waitForFunction(() => window.__OT.GameState.status === 'PLAYING');
      await nextFrames(page, 3);
      expect(await look(page)).toBe(false);
      await page.keyboard.up('KeyL');

      // Held into a pause: cleared, and still clear on resume.
      await page.keyboard.down('KeyL');
      await expect.poll(() => look(page)).toBe(true);
      await page.locator('#btnHudSettings').click();
      await expect.poll(() => page.evaluate(() => window.__OT.GameState.status)).toBe('PAUSED');
      await expect.poll(() => look(page)).toBe(false);
      await expect(mirror(page)).toBeHidden();
      if (vp.width === 1280) await expect(page.locator('#pauseControls [data-aid="look"]')).toHaveText(/LOOK BACK · hold L$/);
      await page.locator('#btnSettingsDone').click();
      await page.waitForFunction(() => window.__OT.GameState.status === 'PLAYING');
      await nextFrames(page, 3);
      expect(await look(page)).toBe(false);
      await page.keyboard.up('KeyL');
      expect(problems).toEqual([]);
    });
  });
}

test.describe('desktop 1280x720', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('a rebound LOOK BACK key looks back and L does not', async ({ page }) => {
    const problems = watchPage(page);
    await page.addInitScript((key) => localStorage.setItem(key, JSON.stringify({ bestScore: 5000, controls: { coachSeen: true }, settings: { keys: { look: 'KeyU' } } })), SAVE_KEY);
    await race(page);
    await page.waitForFunction(() => window.__OT.InputState.keyMap && window.__OT.InputState.keyMap.KeyU === 'KeyL');
    await page.keyboard.down('KeyU');
    await expect.poll(() => look(page)).toBe(true);
    await page.keyboard.up('KeyU');
    await expect.poll(() => look(page)).toBe(false);
    await page.keyboard.down('KeyL');
    await nextFrames(page, 4);
    expect(await look(page)).toBe(false);
    await page.keyboard.up('KeyL');
    await page.locator('#btnHudSettings').click();
    await expect(page.locator('[data-key-action="look"]')).toHaveText('U');
    await expect(page.locator('#pauseControls [data-aid="look"]')).toHaveText(/LOOK BACK · hold U$/);
    expect(problems).toEqual([]);
  });

  test('the pad: hold RS to look back; RS rebound to WARP does not', async ({ page }) => {
    const problems = watchPage(page);
    await fakePad(page);
    await race(page);
    await page.evaluate((b) => window.__btn(b, true), RS);
    await expect.poll(() => look(page)).toBe(true);
    await expect(mirror(page)).toBeVisible();
    expect(await page.evaluate(() => window.__OT.InputState.lastInput), 'RS counts as the pad in hand').toBe('pad');
    await page.evaluate((b) => window.__btn(b, false), RS);
    await expect.poll(() => look(page)).toBe(false);
    await expect(mirror(page)).toBeHidden();
    await page.locator('#btnHudSettings').click();
    await expect(page.locator('#pauseControls [data-aid="look"]')).toHaveText(/LOOK BACK · hold RS$/);
    await expect(page.locator('#setPad [data-pad-look]')).toHaveText('Hold RS (right-stick click) to LOOK BACK.');
    expect(problems).toEqual([]);
  });

  test('with RS rebound to WARP, RS warps and never looks back', async ({ page }) => {
    const problems = watchPage(page);
    await fakePad(page, { padMap: { boost: RS } });
    await race(page);
    await page.waitForFunction(() => Array.isArray(window.__OT.InputState.padMap));
    await page.evaluate((b) => window.__btn(b, true), RS);
    await nextFrames(page, 4);
    expect(await look(page)).toBe(false);
    await page.evaluate((b) => window.__btn(b, false), RS);
    await page.locator('#btnHudSettings').click();
    await expect(page.locator('#setPad [data-pad-look]')).toHaveText('LOOK BACK is off the pad: RS is WARP.');
    expect(problems).toEqual([]);
  });
});
