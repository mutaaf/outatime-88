import { describe, it, expect, vi } from 'vitest';
import { chainStep, ladderRate, createLadder } from '../../src/chain-ladder.js';

// Ticket 0381: each near-miss in a chain rings one step higher, and the ladder falls when the
// chain lapses or ends.
describe('near-miss pitch ladder (0381)', () => {
  it('chainStep maps the nth chime of a chain to 0..7 and holds at the top', () => {
    expect(chainStep(0)).toBe(0); // a reset chain
    expect(chainStep(1)).toBe(0); // the first chime
    expect(chainStep(2)).toBe(1);
    expect(chainStep(8)).toBe(7);
    expect(chainStep(9)).toBe(7);
    expect(chainStep(500)).toBe(7);
    expect(chainStep(-3)).toBe(0);
    expect(chainStep(NaN)).toBe(0);
    for (let n = 1; n < 30; n++) expect(chainStep(n + 1)).toBeGreaterThanOrEqual(chainStep(n));
  });

  it('every step is strictly higher than the one before, and step 0 is the plain chime', () => {
    expect(ladderRate(0)).toBe(1);
    for (let s = 1; s < 8; s++) expect(ladderRate(s)).toBeGreaterThan(ladderRate(s - 1));
    expect(ladderRate(9)).toBe(ladderRate(7));
    expect(ladderRate(7)).toBeLessThanOrEqual(2.6); // a major tenth up at most: still a chime, not a squeak
  });

  function stubEngine(withSample) {
    const calls = [];
    return {
      calls,
      sample: (name, rate) => { if (withSample) calls.push(['sample', name, rate]); return withSample; },
      playTone: (hz) => { calls.push(['tone', hz]); },
    };
  }

  it('rises chime by chime through the sample bank, holds at the top, and falls on reset', () => {
    const se = stubEngine(true);
    const lad = createLadder();
    for (let i = 0; i < 10; i++) lad.ring(se);
    const rates = se.calls.map((c) => c[2]);
    expect(se.calls.every((c) => c[0] === 'sample' && c[1] === 'coin')).toBe(true);
    for (let i = 1; i < 8; i++) expect(rates[i]).toBeGreaterThan(rates[i - 1]);
    expect(rates[8]).toBe(rates[7]);
    expect(rates[9]).toBe(rates[7]);
    lad.reset();
    lad.ring(se);
    expect(se.calls.at(-1)[2]).toBe(1);
  });

  it('with no samples, the synth chime is the coin blip shifted up the ladder (one voice per blip)', () => {
    vi.useFakeTimers();
    const se = stubEngine(false);
    const lad = createLadder();
    for (let i = 0; i < 3; i++) { lad.ring(se); vi.advanceTimersByTime(100); }
    vi.useRealTimers();
    const hz = se.calls.map((c) => c[1]);
    expect(hz.length).toBe(6); // two blips per chime, exactly like playCoinPickup
    expect(hz[0]).toBeCloseTo(587.33, 2);
    expect(hz[1]).toBeCloseTo(880, 2);
    expect(hz[2]).toBeGreaterThan(hz[0]);
    expect(hz[4]).toBeGreaterThan(hz[2]);
    expect(hz[5]).toBeGreaterThan(hz[3]);
  });

  it('falls back to the base when no near-miss rings for the lapse window, even if the combo lives on', () => {
    const se = stubEngine(true);
    const lad = createLadder(5);
    lad.ring(se, 10); lad.ring(se, 12); lad.ring(se, 16.9); // a chain: 1, 2, 3 (gaps under 5 s)
    expect(se.calls[2][2]).toBeGreaterThan(se.calls[1][2]);
    lad.ring(se, 22.5); // 5.6 s later: coins kept the combo alive, but the near-miss chain lapsed
    expect(se.calls.at(-1)[2]).toBe(1);
    lad.ring(se, 23);
    lad.ring(se, 1); // a new race restarts the clock: never carry a high step over
    expect(se.calls.at(-1)[2]).toBe(1);
  });
});
