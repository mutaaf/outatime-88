// Install-sheet screenshots (ticket 0346): every screenshot the built manifest lists is served
// under the base path as the image type it claims. The shape, size and precache rules are unit
// tested in tests/unit/manifest-screenshots.test.js.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { APP } from './helpers.js';

test('every manifest screenshot is served under /outatime/ with its declared type', async ({ request }) => {
  const res = await request.get(`${APP}manifest.webmanifest`);
  expect(res.status()).toBe(200);
  const shots = (await res.json()).screenshots || [];
  expect(shots.filter((s) => s.form_factor === 'narrow').length).toBeGreaterThan(0);
  expect(shots.filter((s) => s.form_factor === 'wide').length).toBeGreaterThan(0);
  for (const s of shots) {
    const url = new URL(s.src, `http://x${APP}manifest.webmanifest`).pathname;
    expect(url.startsWith(APP), url).toBe(true);
    const img = await request.get(url);
    expect(img.status(), url).toBe(200);
    expect(img.headers()['content-type'], url).toContain(s.type);
  }
});

test('the built service worker never precaches the screenshots', () => {
  const list = JSON.parse(readFileSync('dist/outatime/sw.js', 'utf8').match(/JSON\.parse\('(.*)'\)/)[1]);
  expect(list).toContain('manifest.webmanifest');
  expect(list.filter((f) => f.startsWith('shots/'))).toEqual([]);
});
