// Ticket 0358: an audio output going away (headphones out, headset dropped) pauses a solo race.
import { describe, it, expect, vi } from 'vitest';
import { shouldPauseOnOutputChange, countOutputs, watchOutputs } from '../../src/output-watch.js';

const playing = { status: 'PLAYING', mode: 'ARCADE' };

describe('shouldPauseOnOutputChange', () => {
  it('pauses only when an output goes away during a solo race', () => {
    expect(shouldPauseOnOutputChange(2, 1, playing)).toBe(true);
    expect(shouldPauseOnOutputChange(3, 1, { status: 'PLAYING', mode: 'ENDLESS' })).toBe(true);
  });
  it('ignores equal or more outputs', () => {
    expect(shouldPauseOnOutputChange(2, 2, playing)).toBe(false);
    expect(shouldPauseOnOutputChange(1, 2, playing)).toBe(false);
  });
  it('ignores live races and anything but PLAYING', () => {
    expect(shouldPauseOnOutputChange(2, 1, { status: 'PLAYING', mode: 'LIVE' })).toBe(false);
    for (const status of ['PAUSED', 'MENU', 'GRID', 'FINISHED']) {
      expect(shouldPauseOnOutputChange(2, 1, { status, mode: 'ARCADE' })).toBe(false);
    }
  });
  it('ignores an unknown count (no baseline yet, or a failed read)', () => {
    expect(shouldPauseOnOutputChange(null, 1, playing)).toBe(false);
    expect(shouldPauseOnOutputChange(2, null, playing)).toBe(false);
    expect(shouldPauseOnOutputChange(undefined, undefined, playing)).toBe(false);
  });
});

describe('countOutputs', () => {
  it('counts audiooutput entries only', () => {
    expect(countOutputs([{ kind: 'audiooutput' }, { kind: 'audioinput' }, { kind: 'audiooutput' }, { kind: 'videoinput' }])).toBe(2);
    expect(countOutputs([])).toBe(0);
    expect(countOutputs(null)).toBe(null);
  });
});

describe('watchOutputs', () => {
  const flush = () => new Promise((r) => setTimeout(r, 0));
  function fakeDevices(lists) {
    const listeners = [];
    let i = 0;
    return {
      enumerateDevices: vi.fn(() => Promise.resolve(lists[Math.min(i++, lists.length - 1)])),
      addEventListener: (type, fn) => { if (type === 'devicechange') listeners.push(fn); },
      fire: () => listeners.forEach((fn) => fn()),
    };
  }
  const outs = (n) => Array.from({ length: n }, () => ({ kind: 'audiooutput' }));

  it('pauses on a drop, not on a rise, one read per devicechange', async () => {
    const md = fakeDevices([outs(2), outs(1), outs(2)]);
    const pause = vi.fn();
    const state = { ...playing };
    watchOutputs({ mediaDevices: md, state, pause });
    await flush();
    expect(md.enumerateDevices).toHaveBeenCalledTimes(1);
    md.fire(); await flush();
    expect(md.enumerateDevices).toHaveBeenCalledTimes(2);
    expect(pause).toHaveBeenCalledTimes(1);
    md.fire(); await flush();
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('does nothing when the read rejects or mediaDevices is missing', async () => {
    const pause = vi.fn();
    const md = { enumerateDevices: vi.fn(() => Promise.reject(new Error('nope'))), addEventListener: vi.fn() };
    expect(() => watchOutputs({ mediaDevices: md, state: playing, pause })).not.toThrow();
    await flush();
    expect(pause).not.toHaveBeenCalled();
    expect(() => watchOutputs({ mediaDevices: undefined, state: playing, pause })).not.toThrow();
    expect(() => watchOutputs({ mediaDevices: { enumerateDevices: () => { throw new Error('x'); }, addEventListener() {} }, state: playing, pause })).not.toThrow();
  });

  it('an older read still counts when the newer one fails (unplug fires devicechange twice)', async () => {
    const pause = vi.fn();
    let n = 0;
    const listeners = [];
    const md = {
      enumerateDevices: vi.fn(() => (++n === 3 ? Promise.reject(new Error('busy')) : Promise.resolve(outs(n === 1 ? 2 : 1)))),
      addEventListener: (t, fn) => listeners.push(fn),
    };
    watchOutputs({ mediaDevices: md, state: { ...playing }, pause });
    await flush();
    listeners[0](); listeners[0](); // read 2 (1 output) and read 3 (rejects) in flight together
    await flush();
    expect(pause).toHaveBeenCalledTimes(1);
  });
});
