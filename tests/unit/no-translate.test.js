// No auto-translate (ticket 0326): the game is English-only and its HUD rewrites text nodes every
// frame, so a browser translating the page mangles invented names and change-only HUD writes.
// The two game pages opt out (HTML `translate="no"` + Google's notranslate meta); the static
// player guide stays translatable.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';

const htmlTag = (src) => (src.match(/<html\b[^>]*>/i) || [''])[0];
const NOTRANSLATE = /<meta\s+name="google"\s+content="notranslate"\s*\/?>/i;

const check = (file) => {
  const src = readFileSync(file, 'utf8');
  expect(htmlTag(src)).toMatch(/\btranslate="no"/);
  expect(htmlTag(src)).toMatch(/\blang="en"/);
  expect(src).toMatch(NOTRANSLATE);
};

describe('browsers do not auto-translate the game (ticket 0326)', () => {
  it('index.html opts out', () => check('index.html'));
  it('pad.html opts out', () => check('pad.html'));

  it('the guide stays translatable', () => {
    const src = readFileSync('guide/index.html', 'utf8');
    expect(htmlTag(src)).not.toMatch(/translate=/);
    expect(src).not.toMatch(/notranslate/);
  });

  // `npm test` runs before the build in the gate, so with no dist/ this shows as skipped, never as a pass.
  const BUILT = ['dist/outatime/index.html', 'dist/outatime/pad.html'];
  it.skipIf(!BUILT.every((f) => existsSync(f)))('the built pages keep the opt-out', () => {
    BUILT.forEach(check);
  });
});
