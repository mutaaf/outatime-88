// Two tabs, one save (ticket 0314): the three-way merge and the guard on another tab's value.
import { describe, it, expect } from 'vitest';
import { mergeSaves, readSave, same } from '../../src/save-merge.js';
import { startSaveSync } from '../../src/save-sync.js';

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
  function fakeTab(store) {
    const listeners = [];
    const mem = new Map();
    globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
    const win = { addEventListener: (t, f) => listeners.push(f), document: null };
    const fire = (raw) => { mem.set(store.key, raw); for (const f of listeners) f({ key: store.key, newValue: raw }); };
    return { win, fire, mem };
  }

  it('folds another tab in on the title, defers it in a race and stores both meanwhile', () => {
    const store = {
      key: 'k', data: save({ fluxCoins: 100 }),
      load() { const p = JSON.parse(localStorage.getItem(this.key)); this.data = Object.assign({}, this.data, p); },
      save() { localStorage.setItem(this.key, JSON.stringify(this.data)); this.persistFailed = false; },
    };
    const tab = fakeTab(store);
    const state = { status: 'TITLE' };
    let folds = 0;
    startSaveSync(store, state, { win: tab.win, onFold: () => folds++ });
    const live = store.data;

    tab.fire(JSON.stringify(save({ fluxCoins: 400, bestScore: 9 })));
    expect(store.data).toBe(live); // in place
    expect(store.data.fluxCoins).toBe(400);
    expect(folds).toBe(1);

    tab.fire('junk');
    expect(folds).toBe(1);
    expect(store.data.fluxCoins).toBe(400);

    state.status = 'PLAYING';
    store.data.fluxCoins += 10; // the race earns
    tab.fire(JSON.stringify(save({ fluxCoins: 1400, bestScore: 9 }))); // the other tab earns 1000
    expect(store.data.fluxCoins).toBe(410); // the live race's save is untouched
    store.save();
    expect(JSON.parse(tab.mem.get('k')).fluxCoins).toBe(1410);
    store.data.fluxCoins += 5;
    store.save();
    expect(JSON.parse(tab.mem.get('k')).fluxCoins).toBe(1415); // counted once
    state.status = 'GAMEOVER';
    store.data.fluxCoins += 100; // results
    store.save();
    expect(store.data.fluxCoins).toBe(1515);
    expect(JSON.parse(tab.mem.get('k')).fluxCoins).toBe(1515);
    expect(store.data.bestScore).toBe(9);
  });
});
