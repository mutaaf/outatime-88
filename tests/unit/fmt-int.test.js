import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fmtInt, scoreText } from '../../src/hud.js';

// Ticket 0344: numbers read the same in every browser language (Latin digits, comma groups).
describe('fmtInt', () => {
  it('groups with commas like en-US', () => {
    expect(fmtInt(0)).toBe('0');
    expect(fmtInt(999)).toBe('999');
    expect(fmtInt(1234)).toBe('1,234');
    expect(fmtInt(1234567)).toBe('1,234,567');
    expect(fmtInt(-1234)).toBe('-1,234');
  });
  it('rounds and treats junk as 0', () => {
    expect(fmtInt(1234.6)).toBe('1,235');
    expect(fmtInt(NaN)).toBe('0');
    expect(fmtInt(undefined)).toBe('0');
  });
  it('the score plate uses it', () => {
    expect(scoreText(1234567)).toBe('1,234,567 PTS');
    expect(scoreText(-50)).toBe('0 PTS');
  });
});

describe('no host-locale number formatting in src/', () => {
  const walk = (d) => readdirSync(d).flatMap((f) => {
    const p = join(d, f);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : [];
  });
  it('every toLocaleString names a locale', () => {
    const bad = walk('src').filter((f) => /toLocaleString\(\s*\)/.test(readFileSync(f, 'utf8')));
    expect(bad).toEqual([]);
  });
});
