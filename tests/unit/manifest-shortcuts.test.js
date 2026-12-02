// Launcher shortcuts (ticket 0320): long-pressing the installed icon offers DAILY, ENDLESS and
// THIS WEEK. Each shortcut is a deep link (ticket 0110) inside the app's scope, so it opens a
// screen and never starts a race without a tap.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { parseDeepLink } from '../../src/deeplink.js';

const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
const ORIGIN = 'https://example.test';
// Manifest urls resolve against the manifest's own URL, not start_url.
const at = (u) => new URL(u, `${ORIGIN}/outatime/manifest.webmanifest`);

describe('manifest shortcuts (ticket 0320)', () => {
  const list = manifest.shortcuts || [];

  it('offers three shortcuts: daily, endless and this week\'s board', () => {
    expect(list).toHaveLength(3);
    const deep = list.map((s) => parseDeepLink(at(s.url).search, 6));
    expect(deep[0].play).toBe('daily');
    expect(deep[1].play).toBe('infinite');
    expect(deep[2].board).toEqual({ board: 'week', mode: 'ARCADE' });
  });

  it('keeps every url inside scope and every icon on disk', () => {
    expect(list.length).toBeGreaterThan(0);
    const scope = new URL(manifest.scope, ORIGIN).href;
    for (const s of list) {
      expect(at(s.url).href.startsWith(scope), s.url).toBe(true);
      expect(at(s.url).pathname, 'opens the page itself').toBe(at(manifest.start_url).pathname);
      expect(s.name).toBeTruthy();
      expect(s.short_name.length).toBeLessThanOrEqual(12);
      expect(s.icons.length).toBeGreaterThan(0);
      for (const i of s.icons) expect(existsSync(`public/${i.src}`), i.src).toBe(true);
    }
  });

});
