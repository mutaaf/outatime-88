// Ask the browser to keep the save (ticket 0336): once per install, never throws, remembers the answer.
import { describe, it, expect, vi } from 'vitest';
import { askToKeep, shouldAsk, FIELD } from '../../src/persist-save.js';
import { persistLine } from '../../src/career-stats.js';

const storage = (persistImpl) => ({ persist: vi.fn(persistImpl) });

describe('askToKeep', () => {
  it('resolve true: stores granted and writes the save', async () => {
    const save = {};
    const write = vi.fn();
    const s = storage(async () => true);
    expect(await askToKeep(save, s, write)).toBe('granted');
    expect(save[FIELD]).toBe('granted');
    expect(s.persist).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalled();
  });

  it('resolve false: stores denied', async () => {
    const save = {};
    expect(await askToKeep(save, storage(async () => false))).toBe('denied');
    expect(save[FIELD]).toBe('denied');
  });

  it('a rejected promise stores error and does not throw', async () => {
    const save = {};
    await expect(askToKeep(save, storage(async () => { throw new Error('no'); }))).resolves.toBe('error');
    expect(save[FIELD]).toBe('error');
  });

  it('a persist that throws synchronously stores error and does not throw', async () => {
    const save = {};
    await expect(askToKeep(save, storage(() => { throw new TypeError('boom'); }))).resolves.toBe('error');
  });

  it('a missing API (no storage, no persist) stores unsupported', async () => {
    const a = {};
    expect(await askToKeep(a, undefined)).toBe('unsupported');
    const b = {};
    expect(await askToKeep(b, {})).toBe('unsupported');
    expect(b[FIELD]).toBe('unsupported');
  });

  it('a getter that throws (blocked API) stores error and does not throw', async () => {
    const save = {};
    const s = { get persist() { throw new Error('blocked'); } };
    await expect(askToKeep(save, s)).resolves.toBe('error');
  });

  it('asks at most once: a second call and a double tap make no second request', async () => {
    const save = {};
    const s = storage(async () => true);
    const [first, second] = await Promise.all([askToKeep(save, s), askToKeep(save, s)]);
    expect([first, second]).toEqual(['granted', null]);
    expect(await askToKeep(save, s)).toBeNull();
    expect(s.persist).toHaveBeenCalledTimes(1);
  });

  it('once per install also across a reload: any stored answer means no new request', async () => {
    for (const v of ['granted', 'denied', 'error', 'unsupported', 'asking']) {
      const s = storage(async () => true);
      expect(await askToKeep({ [FIELD]: v }, s)).toBeNull();
      expect(s.persist).not.toHaveBeenCalled();
    }
  });

  it('a write that throws does not break the ask', async () => {
    const save = {};
    expect(await askToKeep(save, storage(async () => true), () => { throw new Error('quota'); })).toBe('granted');
  });
});

describe('shouldAsk / persistLine', () => {
  it('only a never-asked save asks; a missing save never does', () => {
    expect(shouldAsk({})).toBe(true);
    expect(shouldAsk({ [FIELD]: '' })).toBe(true);
    expect(shouldAsk({ [FIELD]: 'denied' })).toBe(false);
    expect(shouldAsk(null)).toBe(false);
  });

  it('the stats line matches the stored result, and says nothing otherwise', () => {
    expect(persistLine({ [FIELD]: 'granted' })).toEqual({ text: 'SAVE PROTECTED', tone: 'on' });
    expect(persistLine({ [FIELD]: 'denied' })).toEqual({ text: 'SAVE MAY BE CLEARED BY THE BROWSER', tone: 'denied' });
    for (const v of ['', 'asking', 'error', 'unsupported', undefined, 42]) expect(persistLine({ [FIELD]: v })).toBeNull();
    expect(persistLine(null)).toBeNull();
  });
});

describe('wireKeepSave (the results card listener)', () => {
  // Node has no DOM: a stand-in card, Element and navigator.storage are enough for the rules.
  class FakeEl { constructor(button) { this.button = button; } closest(sel) { return sel === 'button' && this.button ? this : null; } }
  const card = () => {
    const l = {};
    return { addEventListener: (type, fn, capture) => { l.type = type; l.fn = fn; l.capture = capture; }, l };
  };
  const setup = (persistImpl = async () => true) => {
    vi.stubGlobal('Element', FakeEl);
    const s = storage(persistImpl);
    vi.stubGlobal('navigator', { storage: s });
    return s;
  };

  it('listens for clicks in the capture phase (runs before a button hides the card)', async () => {
    const { wireKeepSave } = await import('../../src/persist-save.js');
    setup();
    const c = card();
    wireKeepSave(c, { data: {}, save() {} });
    expect(c.l.type).toBe('click');
    expect(c.l.capture).toBe(true);
    vi.unstubAllGlobals();
  });

  it('a click off a button never asks; the first button click asks once, a second does not', async () => {
    const { wireKeepSave } = await import('../../src/persist-save.js');
    const s = setup();
    const c = card();
    const store = { data: {}, save: vi.fn() };
    wireKeepSave(c, store);
    c.l.fn({ target: new FakeEl(false) });
    expect(s.persist).not.toHaveBeenCalled();
    c.l.fn({ target: new FakeEl(true) });
    c.l.fn({ target: new FakeEl(true) });
    await vi.waitFor(() => expect(store.data[FIELD]).toBe('granted'));
    expect(s.persist).toHaveBeenCalledTimes(1);
    expect(store.save).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('reads the live save at click time (a racer switch replaces store.data)', async () => {
    const { wireKeepSave } = await import('../../src/persist-save.js');
    setup();
    const c = card();
    const store = { data: { [FIELD]: 'denied' }, save() {} };
    wireKeepSave(c, store);
    store.data = {}; // another racer's save, never asked
    c.l.fn({ target: new FakeEl(true) });
    await vi.waitFor(() => expect(store.data[FIELD]).toBe('granted'));
    vi.unstubAllGlobals();
  });

  it('no card or no store: nothing is wired and nothing throws', async () => {
    const { wireKeepSave } = await import('../../src/persist-save.js');
    expect(() => wireKeepSave(null, { data: {} })).not.toThrow();
    expect(() => wireKeepSave(card(), null)).not.toThrow();
  });
});
