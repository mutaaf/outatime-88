// The phone's browser bar takes the colour of the era you warped into (ticket 0327).
import { describe, it, expect } from 'vitest';
import { ERAS } from '../../src/data.js';
import { ERA_PALETTES } from '../../src/era-palettes.js';
import { DEFAULT_THEME, eraThemeColor, createEraChrome } from '../../src/era-chrome.js';

const HEX = /^#[0-9a-f]{6}$/i;
const G = (o) => ({ status: 'PLAYING', eraIndex: 0, warpFxTimer: 0, ...o });

describe('eraThemeColor', () => {
  it('maps every era to its own palette horizon, a valid #rrggbb, from ERA_PALETTES', () => {
    expect(ERAS.length).toBeGreaterThan(0);
    ERAS.forEach((era, i) => {
      const c = eraThemeColor(G({ eraIndex: i }), ERAS, ERA_PALETTES);
      expect(c).toMatch(HEX);
      expect(c).toBe(ERA_PALETTES[era.id].horizon);
    });
  });

  it('is the page default on the title, the results and anything not a race', () => {
    expect(DEFAULT_THEME).toBe('#05050d');
    for (const status of ['TITLE', 'GAMEOVER', 'LIVE_DONE', undefined]) {
      expect(eraThemeColor(G({ status, eraIndex: 2 }), ERAS, ERA_PALETTES)).toBe(DEFAULT_THEME);
    }
    expect(eraThemeColor(null, ERAS, ERA_PALETTES)).toBe(DEFAULT_THEME);
  });

  it('follows the era on the grid, racing, paused and at a continue', () => {
    for (const status of ['GRID', 'PLAYING', 'PAUSED', 'CONTINUE']) {
      expect(eraThemeColor(G({ status, eraIndex: 2 }), ERAS, ERA_PALETTES)).toBe(ERA_PALETTES[ERAS[2].id].horizon);
    }
  });

  it('holds (null) during the warp flash, so the bar changes after it', () => {
    expect(eraThemeColor(G({ warpFxTimer: 0.5 }), ERAS, ERA_PALETTES)).toBeNull();
  });

  it('falls back to the default for an era without a palette', () => {
    expect(eraThemeColor(G({ eraIndex: 99 }), ERAS, ERA_PALETTES)).toBe(DEFAULT_THEME);
  });
});

function fakeMeta(content) {
  let c = content;
  const meta = { writes: 0, getAttribute: () => c, setAttribute: (k, v) => { if (k === 'content') { c = v; meta.writes++; } } };
  return meta;
}

describe('createEraChrome', () => {
  it('writes the meta only when the colour changes, never per frame', () => {
    const meta = fakeMeta(DEFAULT_THEME);
    const chrome = createEraChrome(meta, ERAS, ERA_PALETTES);
    const g = G({ status: 'TITLE' });
    for (let i = 0; i < 30; i++) chrome.frame(g);
    expect(meta.writes).toBe(0);
    g.status = 'PLAYING';
    for (let i = 0; i < 30; i++) chrome.frame(g);
    expect(meta.writes).toBe(1);
    expect(meta.getAttribute('content')).toBe(ERA_PALETTES[ERAS[0].id].horizon);
    // A warp: held through the flash, then one write for the new era.
    g.eraIndex = 1; g.warpFxTimer = 0.9;
    for (let i = 0; i < 10; i++) chrome.frame(g);
    expect(meta.writes).toBe(1);
    g.warpFxTimer = 0;
    for (let i = 0; i < 10; i++) chrome.frame(g);
    expect(meta.writes).toBe(2);
    expect(meta.getAttribute('content')).toBe(ERA_PALETTES[ERAS[1].id].horizon);
    g.status = 'TITLE';
    chrome.frame(g);
    expect(meta.getAttribute('content')).toBe(DEFAULT_THEME);
    expect(meta.writes).toBe(3);
  });

  it('does nothing without a meta', () => {
    expect(() => createEraChrome(null, ERAS, ERA_PALETTES).frame(G())).not.toThrow();
  });
});
