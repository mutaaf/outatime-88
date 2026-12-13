// Ticket 0204: the pause shows one screen of controls for the input in hand.
import { describe, it, expect } from 'vitest';
import { aidsNote, controlsKind, controlRows, lookNote, pauseNote } from '../../src/controls-ref.js';

const rows = (kind, opts) => Object.fromEntries(controlRows(kind, opts).rows.map((r) => [r.label, r.value]));
const LABELS = ['STEER', 'GAS', 'BRAKE', 'WARP', 'NOS', 'JUMP'];

describe('controlsKind', () => {
  it('follows the input in hand, and guesses from the pointer before any input', () => {
    expect(controlsKind('pad', false)).toBe('pad');
    expect(controlsKind('phone', true)).toBe('touch'); // the TV's own pause has no sheet
    expect(controlsKind('touch', false)).toBe('touch');
    expect(controlsKind('keys', true)).toBe('keys');
    expect(controlsKind('', true)).toBe('touch');
    expect(controlsKind('', false)).toBe('keys');
    expect(controlsKind(undefined, false)).toBe('keys');
  });

  it('a connected pad wins over the key or click that opened the pause', () => {
    expect(controlsKind('keys', false, true)).toBe('pad');
    expect(controlsKind('touch', true, true)).toBe('pad');
    expect(controlsKind('keys', false, false)).toBe('keys');
  });
});

describe('controlRows', () => {
  it('lists the same six actions, in order, for every input', () => {
    for (const kind of ['keys', 'pad', 'touch']) {
      const r = controlRows(kind, {});
      expect(r.rows.map((x) => x.label)).toEqual(LABELS);
      expect(r.rows.every((x) => x.value && x.value.length <= 24)).toBe(true);
      expect(r.title).toBeTruthy();
    }
  });

  it('names the default keys and the arrows that always drive', () => {
    expect(rows('keys', { keys: null })).toEqual({
      STEER: 'A D · ← →', GAS: 'W · ↑', BRAKE: 'S · ↓', WARP: 'SPACE', NOS: 'L-SHIFT · R-SHIFT · N', JUMP: 'H · E',
    });
  });

  it('names rebound keys (0013)', () => {
    const r = rows('keys', { keys: { left: 'KeyJ', right: 'KeyL', up: 'KeyI', down: 'KeyK', boost: 'KeyO', nos: 'Slash' } });
    // J, I and K are reserved game keys, so that save is invalid and falls back to the defaults as a whole
    expect(r.STEER).toBe('A D · ← →');
    const ok = rows('keys', { keys: { left: 'KeyU', right: 'KeyO', up: 'Digit8', down: 'Digit9', boost: 'Semicolon', nos: 'Slash' } });
    expect(ok).toMatchObject({ STEER: 'U O · ← →', GAS: '8 · ↑', BRAKE: '9 · ↓', WARP: ';', NOS: '/ · R-SHIFT · N' });
  });

  it('names pad buttons, never a key', () => {
    const r = rows('pad', {});
    expect(r).toMatchObject({ GAS: 'A · RT', BRAKE: 'B · LT', WARP: 'X · RB', NOS: 'LB', JUMP: 'Y' });
    expect(Object.values(r).join(' ')).not.toMatch(/SPACE|SHIFT|←/);
  });

  it('names the touch pads, and the steering the player picked', () => {
    expect(rows('touch', {})).toEqual({ STEER: 'STICK', GAS: 'AUTO', BRAKE: 'DRIFT', WARP: 'WARP', NOS: 'NOS', JUMP: 'JUMP' });
    expect(rows('touch', { movement: 'dpad', autoAccel: false })).toMatchObject({ STEER: 'D-PAD', GAS: 'GAS' });
    expect(rows('touch', { movement: 'floating' })).toMatchObject({ STEER: 'STICK' });
    expect(rows('touch', { movement: 'tilt' })).toMatchObject({ STEER: 'TILT' });
  });
});

describe('aidsNote (0219)', () => {
  it('lists the lane guide only when it is on', () => {
    expect(aidsNote({ laneGuide: true })).toMatch(/LANE GUIDE ON/);
    expect(aidsNote({ laneGuide: false })).toBe('');
    expect(aidsNote({})).toBe('');
    expect(aidsNote(null)).toBe('');
  });
});

describe('pauseNote (0271)', () => {
  it('names START as the pad pause, and A or START to resume, on the pad card only', () => {
    expect(pauseNote('pad')).toMatch(/START · PAUSE/);
    expect(pauseNote('pad')).toMatch(/A or START to resume/);
    expect(pauseNote('keys')).toBe('');
    expect(pauseNote('touch')).toBe('');
  });

  it('a live race never pauses: START is the menu and A stays the gas', () => {
    expect(pauseNote('pad', true)).toBe('START · MENU · START to close');
    expect(pauseNote('pad', true)).not.toMatch(/A or/);
    expect(pauseNote('keys', true)).toBe('');
  });
});

describe('lookNote (0310)', () => {
  it('names the LOOK BACK key, rebound or not, the pad\'s RS and the touch REAR pad', () => {
    expect(lookNote('keys')).toBe('LOOK BACK · hold L');
    expect(lookNote('keys', { keys: { look: 'KeyU' } })).toBe('LOOK BACK · hold U');
    expect(lookNote('keys', { keys: { left: 'KeyA', right: 'KeyL', up: 'KeyW', down: 'KeyS', boost: 'Space', nos: 'ShiftLeft' } })).toBe('LOOK BACK · hold O');
    expect(lookNote('pad')).toBe('LOOK BACK · hold RS');
    expect(lookNote('pad', { words: (t) => t.replace('RS', 'R3') })).toBe('LOOK BACK · hold R3');
    expect(lookNote('pad', { pad: { boost: 11 } })).toBe(''); // RS is WARP now (0298)
    expect(lookNote('touch')).toBe('LOOK BACK · hold REAR');
  });
});

describe('the keyboard card names the keys as printed (ticket 0351)', () => {
  it('on Dvorak the fixed JUMP and NOS keys read their printed letters too', async () => {
    const { setLayoutLabels } = await import('../../src/keybinds.js');
    setLayoutLabels({ KeyW: ',', KeyA: 'a', KeyS: 'o', KeyD: 'e', KeyH: 'd', KeyE: '.', KeyN: 'b' });
    try {
      const r = rows('keys');
      expect(r.STEER).toBe('A E · ← →');
      expect(r.GAS).toBe(', · ↑');
      expect(r.NOS).toBe('L-SHIFT · R-SHIFT · B');
      expect(r.JUMP).toBe('D · .');
    } finally { setLayoutLabels({}); }
  });
});
