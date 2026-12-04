// Settings → PACE (ticket 0332): the setting's normalisation, where it applies, and the scaled
// fixed-step clock (the 1/120 s step never changes, only how much wall time feeds it).
import { describe, it, expect } from 'vitest';
import { paceScale, paceFor } from '../../src/calm-pace.js';
import { normalizeSettings, SETTINGS_DEFAULTS } from '../../src/settings.js';
import { createFixedStep } from '../../src/fixedstep.js';

// The same toy car as fixedstep.test.js: speed with drag, position integrates speed.
function drive(frameSeconds, frames, pace) {
  const clock = createFixedStep({ hz: 120 });
  const car = { x: 0, v: 0 };
  const states = [];
  for (let f = 0; f < frames; f++) {
    const n = clock.advance(frameSeconds * pace);
    for (let i = 0; i < n; i++) {
      car.v += (40 - 0.02 * car.v * car.v) * clock.step;
      car.x += car.v * clock.step;
      states.push(car.x);
    }
  }
  return { x: car.x, states, step: clock.step };
}

describe('PACE setting (0332)', () => {
  it('defaults to 100; a missing key (old save) or junk reads as 100', () => {
    expect(SETTINGS_DEFAULTS.pace).toBe('100');
    expect(normalizeSettings({ difficulty: 'easy' }).pace).toBe('100'); // a save from before 0332
    expect(normalizeSettings(undefined).pace).toBe('100');
    for (const junk of ['50', 60, '', null, 'fast', {}]) expect(normalizeSettings({ pace: junk }).pace).toBe('100');
    expect(normalizeSettings({ pace: '80' }).pace).toBe('80');
    expect(normalizeSettings({ pace: '60' }).pace).toBe('60');
  });

  it('maps the setting to a clock scale; anything else is 1', () => {
    expect(paceScale({ pace: '100' })).toBe(1);
    expect(paceScale({ pace: '80' })).toBe(0.8);
    expect(paceScale({ pace: '60' })).toBe(0.6);
    for (const s of [undefined, null, {}, { pace: '40' }, { pace: 60 }, { pace: '0' }]) expect(paceScale(s)).toBe(1);
  });

  it('applies to solo races only: never a live room, the daily or TV mode', () => {
    const s = { pace: '60' };
    expect(paceFor(s, { mode: 'INFINITE', daily: null }, false)).toBe(0.6);
    expect(paceFor(s, { mode: 'ARCADE', daily: null }, false)).toBe(0.6);
    expect(paceFor(s, { mode: 'LIVE', daily: null }, false)).toBe(1);
    expect(paceFor(s, { mode: 'ARCADE', daily: { day: '2026-12-04' } }, false)).toBe(1);
    expect(paceFor(s, { mode: 'INFINITE', daily: null }, true)).toBe(1);
  });

  it('at 60% the same distance takes 1/0.6 of the wall time, with identical sim state per step', () => {
    const full = drive(1 / 60, 600, 1); // 10 s of wall time at 100%
    const slow = drive(1 / 60, 1000, 0.6); // 16.7 s of wall time at 60%
    expect(full.states).toHaveLength(1200);
    expect(slow.states.length).toBeGreaterThanOrEqual(1199);
    expect(slow.states.length).toBeLessThanOrEqual(1200);
    // Step for step, the paced race is the same race: same dt, same state.
    expect(slow.step).toBe(full.step);
    for (let i = 0; i < slow.states.length; i++) expect(slow.states[i]).toBe(full.states[i]);
    // Over the same wall time, 60% covers 60% of the steps.
    const sameWall = drive(1 / 60, 600, 0.6);
    expect(sameWall.states.length).toBeGreaterThanOrEqual(719);
    expect(sameWall.states.length).toBeLessThanOrEqual(720);
    expect(sameWall.x).toBeLessThan(full.x);
  });

  it('80% at 144 fps steps 80% as often', () => {
    const n = drive(1 / 144, 1440, 0.8).states.length; // 10 s of wall time
    expect(n).toBeGreaterThanOrEqual(959);
    expect(n).toBeLessThanOrEqual(960);
  });
});
