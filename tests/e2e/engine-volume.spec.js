// Engine slider (ticket 0383): Settings → SOUND has separate Engine and Effects rows. Each moves
// only its own bus (engineBus / sfxBus), and both survive a reload.
import { test, expect } from '@playwright/test';
import { APP, watchPage } from './helpers.js';

const SAVE = 'outatime_cruisn_88_save_v2';
const mix = (page) => page.evaluate(() => { const a = window.__OT.audio(); return { engine: a.engineMix, sfx: a.sfxMix, music: a.musicMix }; });

test('Engine and Effects are separate sliders that move only their own level and persist', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto(`${APP}?debug`);
  await page.locator('#btnOpenSettings').click();
  await expect(page.locator('#settingsModal')).toBeVisible();
  const engine = page.getByLabel('Engine', { exact: true });
  const effects = page.getByLabel('Effects', { exact: true });
  await expect(engine).toHaveAttribute('type', 'range');
  await expect(effects).toHaveAttribute('type', 'range');
  await expect(engine).toHaveValue('100'); // a first visit: engine starts at the effects level
  await expect(effects).toHaveValue('100');

  await engine.fill('0');
  expect(await mix(page)).toEqual({ engine: 0, sfx: 1, music: 0.8 });
  await effects.focus();
  await page.keyboard.press('ArrowLeft'); // keyboard operable: one step (5) down
  await expect(effects).toHaveValue('95');
  expect(await mix(page)).toEqual({ engine: 0, sfx: 0.95, music: 0.8 });

  await page.locator('#btnSettingsDone').click();
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).settings, SAVE);
  expect(saved).toMatchObject({ engineVolume: 0, sfxVolume: 0.95 });

  await page.reload();
  expect(await mix(page)).toEqual({ engine: 0, sfx: 0.95, music: 0.8 });
  await page.locator('#btnOpenSettings').click();
  await expect(page.getByLabel('Engine', { exact: true })).toHaveValue('0');
  await expect(page.getByLabel('Effects', { exact: true })).toHaveValue('95');
  expect(problems).toEqual([]);
});

test('an old save with one shared "Engine & effects" level starts the engine at that level', async ({ page }) => {
  await page.addInitScript((k) => {
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem(k, JSON.stringify({ settings: { musicVolume: 0.8, sfxVolume: 0.4, musicStyle: 'auto' } }));
    }
  }, SAVE);
  await page.goto(`${APP}?debug`);
  expect(await mix(page)).toEqual({ engine: 0.4, sfx: 0.4, music: 0.8 });
  await page.locator('#btnOpenSettings').click();
  await expect(page.getByLabel('Engine', { exact: true })).toHaveValue('40');
  await expect(page.getByLabel('Effects', { exact: true })).toHaveValue('40');
});
