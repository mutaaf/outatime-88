// Install-sheet screenshots (ticket 0346): Chrome shows a richer install dialog (a carousel of
// the game instead of a bare name and icon) when the manifest lists screenshots for both form
// factors. They are only for that dialog, so they never join the offline precache.
import { describe, it, expect } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { precacheList, walk } from '../../scripts/precache.mjs';

const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
const shots = manifest.screenshots || [];

/** Pixel size read from the file itself: PNG IHDR or the first JPEG SOF marker. */
function imageSize(file) {
  const b = readFileSync(file);
  if (b.length >= 24 && b.readUInt32BE(0) === 0x89504e47) return { type: 'image/png', w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 4 <= b.length) {
      if (b[i] !== 0xff) break; // not a marker: corrupt stream
      const marker = b[i + 1];
      if (marker === 0xff) { i++; continue; } // fill byte
      if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { i += 2; continue; } // standalone
      const len = b.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        if (i + 9 > b.length) break;
        return { type: 'image/jpeg', h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
      }
      i += 2 + len;
    }
  }
  return { type: 'unknown', w: 0, h: 0 };
}

describe('manifest screenshots (ticket 0346)', () => {
  it('lists at least one narrow and one wide screenshot, each fully described', () => {
    expect(shots.filter((s) => s.form_factor === 'narrow').length).toBeGreaterThanOrEqual(1);
    expect(shots.filter((s) => s.form_factor === 'wide').length).toBeGreaterThanOrEqual(1);
    for (const s of shots) {
      expect(s.src, 'relative to the manifest, never root-absolute').toMatch(/^[\w-]+\/[\w.-]+$/);
      expect(s.sizes).toMatch(/^\d+x\d+$/);
      expect(['image/png', 'image/jpeg', 'image/webp']).toContain(s.type);
      expect(s.label.length).toBeGreaterThan(8);
    }
  });

  it('every file exists, matches its declared size and type, and the form factor fits its shape', () => {
    for (const s of shots) {
      const got = imageSize(`public/${s.src}`);
      expect(got.type, s.src).toBe(s.type);
      expect(`${got.w}x${got.h}`, s.src).toBe(s.sizes);
      // Chrome drops a screenshot whose sides differ by more than 2.3x, or whose form factor
      // contradicts its shape.
      expect(Math.max(got.w, got.h) / Math.min(got.w, got.h)).toBeLessThanOrEqual(2.3);
      expect(s.form_factor === 'wide' ? got.w > got.h : got.h > got.w, s.src).toBe(true);
      // ...and any side outside 320-3840 px.
      expect(Math.min(got.w, got.h), s.src).toBeGreaterThanOrEqual(320);
      expect(Math.max(got.w, got.h), s.src).toBeLessThanOrEqual(3840);
    }
  });

  it('screenshots of one form factor share one aspect ratio (Chrome shows them as one carousel)', () => {
    for (const ff of ['wide', 'narrow']) {
      const ratios = new Set(shots.filter((s) => s.form_factor === ff).map((s) => { const [w, h] = s.sizes.split('x').map(Number); return (w / h).toFixed(3); }));
      expect(ratios.size, ff).toBe(1);
    }
  });

  it('adds under 300 kB in total', () => {
    const total = shots.reduce((n, s) => n + statSync(`public/${s.src}`).size, 0);
    expect(total).toBeGreaterThan(0);
    expect(total).toBeLessThan(300 * 1024);
  });

  it('never joins the offline precache', () => {
    const list = precacheList([], walk('public'));
    expect(shots.length).toBeGreaterThan(0);
    for (const s of shots) expect(list, s.src).not.toContain(s.src);
    expect(list).toContain('manifest.webmanifest');
  });
});
