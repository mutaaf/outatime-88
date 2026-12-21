// Ticket 0374: the 2026 backdrop's fire-company emblem (a ghost in a jar, a painted mark rather
// than sign text) hung half cut at the right edge of the portrait-phone title, beside PLAY. It now
// fades with the signs (0237): whole or not at all at a screen edge. On wide views it is untouched.
import { test, expect } from '@playwright/test';
import { APP, watchPage, nextFrames } from './helpers.js';

const GHOST = [134, 239, 172]; // #86efac, the ghost inside the jar
const DISC = [244, 244, 245]; // #f4f4f5, the emblem's white disc

// pixels within a few levels of `rgb` in a PNG-decoded clip (counted in the page, no image deps)
async function countColour(page, png, rgb) {
  return page.evaluate(async ({ b64, rgb }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - rgb[0]) + Math.abs(d[i + 1] - rgb[1]) + Math.abs(d[i + 2] - rgb[2]) < 24) n++;
    return n;
  }, { b64: png.toString('base64'), rgb });
}

async function titleBackdrop(page, width, height) {
  await page.setViewportSize({ width, height });
  await page.goto(`${APP}?debug`);
  await page.waitForFunction(() => window.__OT.backdrop()?.id === '2026' && window.__OT.backdrop().signs.some((r) => /emblem/.test(r.text)), null, { timeout: 8000 });
  await nextFrames(page, 3);
  // look at the backdrop itself, not the menu over it
  await page.addStyleTag({ content: '#titleScreen { visibility: hidden !important; }' });
  await nextFrames(page, 3);
  return page.evaluate(() => {
    const b = window.__OT.backdrop(), r = b.signs.find((s) => /emblem/.test(s.text));
    return { rw: b.rw, sx: r.sx, w: r.w / b.k, v: r.v };
  });
}

for (const [width, height] of [[390, 844], [360, 780]]) {
  test(`the ghost-jar emblem is never half cut at the edge of the ${width}x${height} title`, async ({ page }, info) => {
    const problems = watchPage(page);
    const e = await titleBackdrop(page, width, height);
    const cut = e.sx < 0 || e.sx + e.w > e.rw;
    expect(cut, 'at rest the emblem starts across the right edge (the case under test)').toBe(true);
    expect(e.v, `emblem at x ${e.sx.toFixed(1)}..${(e.sx + e.w).toFixed(1)} of ${e.rw}`).toBe(0);
    // both edge crops the ticket names: no emblem colours there
    for (const x of [0, width - 50]) {
      const png = await page.screenshot({ clip: { x, y: 250, width: 50, height: 150 } });
      await info.attach(`edge-${x}-${width}x${height}`, { body: png, contentType: 'image/png' });
      expect(await countColour(page, png, GHOST), `ghost green at x ${x}..${x + 50}`).toBe(0);
    }
    expect(problems).toEqual([]);
  });
}

test('on a wide title the emblem shows whole (positive control for the colour count)', async ({ page }, info) => {
  const problems = watchPage(page);
  const e = await titleBackdrop(page, 1280, 720);
  expect(e.sx).toBeGreaterThan(0);
  expect(e.sx + e.w).toBeLessThan(e.rw);
  expect(e.v).toBe(1);
  await info.attach('title-1280x720', { body: await page.screenshot(), contentType: 'image/png' });
  // only the emblem's own column, above the horizon's street reflection
  const png = await page.screenshot({ clip: { x: Math.floor(e.sx), y: 0, width: Math.ceil(e.w), height: 360 } });
  expect(await countColour(page, png, GHOST), 'the ghost is drawn').toBeGreaterThan(0);
  expect(await countColour(page, png, DISC), 'the disc is drawn').toBeGreaterThan(0);
  expect(problems).toEqual([]);
});
