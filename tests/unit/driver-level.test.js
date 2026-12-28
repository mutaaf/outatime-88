import { describe, it, expect } from 'vitest';
import { LEVELS, LEVEL_IDS, presetKeys, levelOf, applyLevel } from '../../src/driver-level.js';
import { SETTINGS_DEFAULTS, normalizeSettings } from '../../src/settings.js';

describe('driver level presets (0388)', () => {
  it('lists the ticket\'s keys for each level', () => {
    expect(LEVEL_IDS).toEqual(['rookie', 'driver', 'pro']);
    expect(presetKeys('rookie')).toEqual({ difficulty: 'easy', pace: '80', rivals: 'fair', start: 'relaxed', coach: true });
    expect(presetKeys('driver')).toEqual({ difficulty: 'normal', pace: '100', rivals: 'pack', start: 'timed' });
    expect(presetKeys('pro')).toEqual({ difficulty: 'hard', pace: '100', rivals: 'pack', start: 'timed' });
    expect(presetKeys('custom')).toBeNull();
    expect(presetKeys('toString')).toBeNull();
    const k = presetKeys('pro'); k.difficulty = 'easy';
    expect(LEVELS.pro.difficulty).toBe('hard'); // a copy, never the table
  });

  it('a fresh save, an empty one and an old one read DRIVER; no new default key', () => {
    expect(levelOf(normalizeSettings())).toBe('driver');
    expect(levelOf({})).toBe('driver');
    expect(levelOf(undefined)).toBe('driver');
    expect(Object.keys(SETTINGS_DEFAULTS)).not.toContain('level');
    expect(Object.keys(SETTINGS_DEFAULTS)).not.toContain('driverLevel');
    // A pre-0332 blob (no pace, no rivals, no start) still reads DRIVER.
    expect(levelOf({ tilt: false, difficulty: 'normal', coach: true, motion: 'auto' })).toBe('driver');
  });

  it('applying each level sets exactly its keys and nothing else, and reads back as that level', () => {
    for (const id of LEVEL_IDS) {
      const before = normalizeSettings({ musicVolume: 0.3, nos: 'toggle', start: 'relaxed', coach: false, motion: 'reduce' });
      const s = { ...before };
      expect(applyLevel(s, id)).toBe(true);
      expect(levelOf(s)).toBe(id);
      const changed = new Set(Object.keys(LEVELS[id]));
      for (const k of new Set([...Object.keys(before), ...Object.keys(s)])) {
        if (!changed.has(k)) expect(s[k], `${id} touched ${k}`).toEqual(before[k]);
      }
      if (LEVELS[id].start === 'timed') expect('start' in s).toBe(false); // unset = TIMED, as the panel stores it
      else expect(s.start).toBe('relaxed');
    }
    expect(applyLevel({}, 'custom')).toBe(false);
  });

  it('PRO and DRIVER leave coach tips as they were; ROOKIE turns them on', () => {
    const s = { coach: false };
    applyLevel(s, 'pro'); expect(s.coach).toBe(false); expect(levelOf(s)).toBe('pro');
    applyLevel(s, 'driver'); expect(s.coach).toBe(false); expect(levelOf(s)).toBe('driver');
    applyLevel(s, 'rookie'); expect(s.coach).toBe(true);
  });

  it('changing any one underlying key turns the level CUSTOM; restoring it brings the name back', () => {
    const flips = { difficulty: 'hard', pace: '60', rivals: 'pack', start: 'timed', coach: false };
    const s = normalizeSettings();
    applyLevel(s, 'rookie');
    for (const [k, v] of Object.entries(flips)) {
      const was = s[k];
      if (k === 'start') delete s.start; else s[k] = v;
      expect(levelOf(s), k).toBe('custom');
      s[k] = was;
      expect(levelOf(s), k).toBe('rookie');
    }
    const p = normalizeSettings(); applyLevel(p, 'pro');
    p.rivals = 'fair'; expect(levelOf(p)).toBe('custom');
    p.rivals = 'pack'; p.start = 'relaxed'; expect(levelOf(p)).toBe('custom');
  });
});
