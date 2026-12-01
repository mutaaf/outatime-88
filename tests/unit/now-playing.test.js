// Ticket 0318: every era has an invented score title, and the pause sheet shows it only on a
// paused race with the sound on.
import { describe, it, expect } from 'vitest';
import { ERAS } from '../../src/data.js';
import { nowPlaying } from '../../src/now-playing.js';

const paused = (eraIndex = 0, extra = {}) => ({ status: 'PAUSED', mode: 'ARCADE', racePhase: 'RACING', eraIndex, ...extra });
const ON = { muted: false, volume: 0.8, musicMix: 0.7 };

describe('era track titles', () => {
  it('every era has a non-empty, unique, upper-case title short enough for one line at 320 px', () => {
    const titles = ERAS.map((e) => e.trackTitle);
    for (const t of titles) {
      expect(typeof t).toBe('string');
      expect(t.trim().length).toBeGreaterThan(0);
      expect(t).toBe(t.toUpperCase());
      expect(t.length).toBeLessThanOrEqual(24);
    }
    expect(new Set(titles).size).toBe(ERAS.length);
  });
});

describe('nowPlaying', () => {
  it('names the current era on a paused race', () => {
    ERAS.forEach((e, i) => expect(nowPlaying(paused(i), ON, ERAS)).toBe(e.trackTitle));
  });
  it('is empty with the sound muted or the master volume at zero', () => {
    expect(nowPlaying(paused(), { muted: true, volume: 0.8, musicMix: 0.7 }, ERAS)).toBe('');
    expect(nowPlaying(paused(), { muted: false, volume: 0, musicMix: 0.7 }, ERAS)).toBe('');
  });
  it('is empty with the MUSIC slider at zero (master and SFX still on)', () => {
    expect(nowPlaying(paused(), { muted: false, volume: 0.8, musicMix: 0 }, ERAS)).toBe('');
  });
  it('is empty while racing, on the grid, after the line, in live rooms and on the title', () => {
    expect(nowPlaying(paused(0, { status: 'PLAYING' }), ON, ERAS)).toBe('');
    expect(nowPlaying(paused(0, { racePhase: 'START' }), ON, ERAS)).toBe('');
    expect(nowPlaying(paused(0, { racePhase: 'FINISHED' }), ON, ERAS)).toBe('');
    expect(nowPlaying(paused(0, { mode: 'LIVE' }), ON, ERAS)).toBe('');
    expect(nowPlaying(paused(0, { status: 'TITLE' }), ON, ERAS)).toBe('');
    expect(nowPlaying(paused(99), ON, ERAS)).toBe('');
    expect(nowPlaying(null, ON, ERAS)).toBe('');
  });
});
