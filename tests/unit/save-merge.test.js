// Two tabs, one save (ticket 0314): the three-way merge and the guard on another tab's value.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mergeSaves, readSave, same } from '../../src/save-merge.js';
import { SAVES_KEY } from '../../src/racer-saves.js';

const save = (over = {}) => ({
  fluxCoins: 250, bestScore: 0, unlockedLevel: 1, onboarded: false, selectedLevel: 0, volume: 0.8,
  progress: {}, bestLaps: {}, upgrades: { engine: 1, tires: 1, flux: 1, hover: 1 },
  garage: { owned: ['A', 'B'], selected: 'A', paint: {}, revealed: [] },
  career: { races: 0, wins: 0, takedowns: 0, warps: 0, rivalsBeaten: 0, dailyStreak: 0, lastDailyDay: '' },
  settings: { shake: true, hud: 1 }, missions: null, endless: null, ...over,
});

describe('mergeSaves', () => {
  it('adopts the other tab when this tab changed nothing, and keeps this tab when the other did', () => {
    const base = save();
    const theirs = save({ fluxCoins: 900, bestScore: 5000 });
    expect(mergeSaves(base, save(), theirs)).toBe(theirs);
    const mine = save({ fluxCoins: 300 });
    expect(mergeSaves(base, mine, save())).toBe(mine);
  });

  it('adds both tabs\' gains to counters and never lowers bests, levels or upgrades', () => {
    const base = save({ fluxCoins: 100 });
    const mine = save({ fluxCoins: 150, bestScore: 300, unlockedLevel: 2, career: { ...base.career, races: 1, takedowns: 2 } });
    const theirs = save({ fluxCoins: 400, bestScore: 900, unlockedLevel: 3, upgrades: { ...base.upgrades, flux: 3 }, career: { ...base.career, races: 2, takedowns: 1 } });
    const m = mergeSaves(base, mine, theirs);
    expect(m.fluxCoins).toBe(450); // 100 + 50 + 300
    expect(m.career.races).toBe(3);
    expect(m.career.takedowns).toBe(3);
    expect(m.bestScore).toBe(900);
    expect(m.unlockedLevel).toBe(3);
    expect(m.upgrades.flux).toBe(3);
  });

  it('a purchase in one tab and earnings in the other both count', () => {
    const base = save({ fluxCoins: 1000 });
    const mine = save({ fluxCoins: 1040 }); // a race earned 40
    const theirs = save({ fluxCoins: 400, garage: { ...base.garage, owned: ['A', 'B', 'C'] } }); // bought C for 600
    const m = mergeSaves(base, mine, theirs);
    expect(m.fluxCoins).toBe(440);
    expect(m.garage.owned).toEqual(['A', 'B', 'C']);
  });

  it('keeps the better medal and best per level, the faster lap, and the union of owned cars', () => {
    const base = save({ progress: { L1: { best: 100, medal: 'bronze' } }, bestLaps: { 0: [30, 28, 28] } });
    const mine = save({ progress: { L1: { best: 500, medal: 'silver' } }, bestLaps: { 0: [29, 28, 27] }, garage: { ...base.garage, owned: ['A', 'B', 'X'] } });
    const theirs = save({ progress: { L1: { best: 300, medal: 'gold' }, L2: { best: 50, medal: null } }, bestLaps: { 0: [31, 26, null] }, garage: { ...base.garage, owned: ['A', 'B', 'Y'] } });
    const m = mergeSaves(base, mine, theirs);
    expect(m.progress).toEqual({ L1: { best: 500, medal: 'gold' }, L2: { best: 50, medal: null } });
    expect(m.bestLaps[0]).toEqual([29, 26, 27]);
    expect(new Set(m.garage.owned)).toEqual(new Set(['A', 'B', 'X', 'Y']));
  });

  it('today\'s missions win over an older day; preferences on a conflict are this tab\'s', () => {
    const base = save({ missions: { day: '2026-11-29', done: 2, best: 2 } });
    const mine = save({ missions: { day: '2026-11-30', done: 1, best: 1 }, volume: 0.2, settings: { shake: false, hud: 1 } });
    const theirs = save({ missions: { day: '2026-11-29', done: 3, best: 3 }, volume: 0.9, settings: { shake: true, hud: 2 } });
    const m = mergeSaves(base, mine, theirs);
    expect(m.missions).toEqual({ day: '2026-11-30', done: 1, best: 1 });
    expect(m.volume).toBe(0.2);
    expect(m.settings).toEqual({ shake: false, hud: 2 }); // each side's own change survives
  });

  it('keeps fields the other tab\'s build does not know, and takes new fields from it', () => {
    const m = mergeSaves(save(), save({ newer: 1, fluxCoins: 1 }), save({ fluxCoins: 251, other: 'x' }));
    expect(m.newer).toBe(1);
    expect(m.other).toBe('x');
    expect(m.fluxCoins).toBe(2); // 250 - 249 + 1
  });

  it('Endless goals: the higher level\'s set; at one level a goal done in either tab is done, never 6 goals', () => {
    const g = (done) => ({ level: 2, active: [{ type: 'COINS', target: 20, done: done[0] }, { type: 'DRIFT', target: 3, done: done[1] }, { type: 'LOOP', target: 1, done: done[2] }] });
    const e = (goals, over = {}) => save({ endless: { bestDistance: 0, bestTier: 0, runs: 0, goals, ...over } });
    const m = mergeSaves(e(g([false, false, false])), e(g([true, false, false]), { runs: 1 }), e(g([false, true, false]), { runs: 1 }));
    expect(m.endless.goals.active.map((x) => x.done)).toEqual([true, true, false]);
    expect(m.endless.runs).toBe(2);
    const up = { level: 3, active: g([false, false, false]).active };
    expect(mergeSaves(e(g([false, false, false])), e(g([true, true, false])), e(up)).endless.goals).toEqual(up);
  });

  it('today\'s mission tally from two tabs adds up even when the base is from yesterday', () => {
    const m = mergeSaves(save({ missions: { day: 'D1', done: 5, best: 3 } }), save({ missions: { day: 'D2', done: 1, best: 1 } }), save({ missions: { day: 'D2', done: 2, best: 2 } }));
    expect(m.missions).toEqual({ day: 'D2', done: 3, best: 2 });
  });

  it('counts distance, hazard deaths and counters that had no base as counters', () => {
    const base = save({ endless: null, career: { ...save().career, distance: 100 } });
    const mine = save({ endless: { runs: 1, hz: { deaths: { OIL: 2 } } }, career: { ...save().career, distance: 150 } });
    const theirs = save({ endless: { runs: 2, hz: { deaths: { OIL: 1, ICE: 1 } } }, career: { ...save().career, distance: 400 } });
    const m = mergeSaves(base, mine, theirs);
    expect(m.career.distance).toBe(450);
    expect(m.endless.runs).toBe(3);
    expect(m.endless.hz.deaths).toEqual({ OIL: 3, ICE: 1 });
  });

  it('never makes coins negative', () => {
    expect(mergeSaves(save({ fluxCoins: 100 }), save({ fluxCoins: 0 }), save({ fluxCoins: 0 })).fluxCoins).toBe(0);
  });
});

describe('readSave', () => {
  it('refuses deleted, junk and non-save values', () => {
    for (const raw of [null, '', '{not json', 'null', '5', '[]', '"x"', '{}', '{"fluxCoins":"lots"}', '{"fluxCoins":-1}']) expect(readSave(raw)).toBe(null);
    expect(readSave('{"fluxCoins":10}')).toEqual({ fluxCoins: 10 });
  });

  it('same() is deep JSON equality', () => {
    expect(same(save(), save())).toBe(true);
    expect(same(save(), save({ fluxCoins: 1 }))).toBe(false);
    expect(same([1], { 0: 1 })).toBe(false);
  });
});

describe('startSaveSync', () => {
  let startSaveSync, PARKED_KEY;
  beforeEach(async () => {
    vi.resetModules(); // `started` is per module
    vi.useFakeTimers();
    ({ startSaveSync, PARKED_KEY } = await import('../../src/save-sync.js'));
  });
  afterEach(() => { vi.useRealTimers(); delete globalThis.localStorage; });

  function setup(data = save({ fluxCoins: 100 })) {
    const mem = new Map();
    globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
    const store = {
      key: 'k', data, failWrites: false,
      load() { const p = JSON.parse(localStorage.getItem(this.key)); this.data = Object.assign({}, this.data, p); },
      save() { if (this.failWrites) { this.persistFailed = true; return; } localStorage.setItem(this.key, JSON.stringify(this.data)); this.persistFailed = false; },
    };
    const listeners = [];
    const win = { addEventListener: (t, f) => listeners.push(f), document: null, setInterval, clearInterval };
    const fire = (raw, key = 'k') => { if (key === 'k') mem.set(key, raw); for (const f of listeners) f({ key, newValue: raw }); };
    const state = { status: 'TITLE' };
    let folds = 0;
    startSaveSync(store, state, { win, onFold: () => folds++ });
    const stored = () => JSON.parse(mem.get('k'));
    return { store, state, fire, stored, folds: () => folds, win };
  }

  it('the parked-saves key is the one src/racer-saves.js writes', () => {
    expect(PARKED_KEY).toBe(SAVES_KEY);
  });

  it('folds another tab in on the title, defers it in a race and stores both meanwhile, counted once', () => {
    const { store, state, fire, stored, folds, win } = setup();
    expect(win.__otSaveSync).toBe(1);
    const live = store.data;
    fire(JSON.stringify(save({ fluxCoins: 400, bestScore: 9 })));
    expect(store.data).toBe(live); // in place
    expect(store.data.fluxCoins).toBe(400);
    expect(folds()).toBe(1);
    fire('junk');
    expect(folds()).toBe(1);

    state.status = 'PLAYING';
    store.data.fluxCoins += 10; // the race earns
    fire(JSON.stringify(save({ fluxCoins: 1400, bestScore: 9 }))); // the other tab earns 1000
    expect(store.data.fluxCoins).toBe(410); // the live race's save is untouched
    store.save();
    expect(stored().fluxCoins).toBe(1410);
    fire(JSON.stringify({ ...stored(), fluxCoins: stored().fluxCoins + 50 })); // and again, from the merge
    store.data.fluxCoins += 5;
    store.save();
    expect(stored().fluxCoins).toBe(1465); // every gain once
    state.status = 'GAMEOVER';
    store.data.fluxCoins += 100; // results
    store.save();
    expect(store.data.fluxCoins).toBe(1565);
    expect(stored().fluxCoins).toBe(1565);
    expect(store.data.bestScore).toBe(9);
  });

  it('a race that ends without a save still folds the waiting save in within a second', () => {
    const { store, state, fire } = setup();
    state.status = 'GRID';
    fire(JSON.stringify(save({ fluxCoins: 700 })));
    expect(store.data.fluxCoins).toBe(100);
    vi.advanceTimersByTime(2000);
    expect(store.data.fluxCoins).toBe(100); // still racing
    state.status = 'TITLE';
    vi.advanceTimersByTime(1000);
    expect(store.data.fluxCoins).toBe(700);
  });

  it('a save this tab replaced (switch racer) is never merged with the old one', () => {
    const { store, state, fire, stored } = setup();
    state.status = 'PLAYING';
    fire(JSON.stringify(save({ fluxCoins: 900 })));
    state.status = 'TITLE';
    store.data = save({ fluxCoins: 5, bestScore: 1 }); // swapSave
    store.save();
    expect(stored().fluxCoins).toBe(5);
    expect(store.data.fluxCoins).toBe(5);
  });

  it('another tab switching racer stops the merging: its next save is not folded in', () => {
    const { store, fire } = setup();
    fire('{}', PARKED_KEY);
    fire(JSON.stringify(save({ fluxCoins: 999 })));
    expect(store.data.fluxCoins).toBe(100);
  });

  it('a failed write keeps the base at what storage holds, so later merges keep this tab\'s gains', () => {
    const { store, fire, stored } = setup();
    store.data.fluxCoins = 130; // +30, not saved yet
    store.failWrites = true;
    fire(JSON.stringify(save({ fluxCoins: 200 }))); // +100 elsewhere
    expect(store.data.fluxCoins).toBe(230);
    expect(stored().fluxCoins).toBe(200);
    fire(JSON.stringify(save({ fluxCoins: 210 }))); // +10 more elsewhere
    expect(store.data.fluxCoins).toBe(240);
  });
});
