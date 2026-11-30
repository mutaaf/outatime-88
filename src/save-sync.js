// A second open tab never erases this one's progress (ticket 0314). Each tab keeps the save in
// memory and save() writes it whole, so without this the tab that saved last replaced the other's
// coins, medals and garage with its stale copy. Here, when another tab stores the save (the
// `storage` event, which fires only in the *other* tabs), this tab folds it in with a three-way
// merge (src/save-merge.js):
//   - on the title, results or any menu: at once, in place, so the screens read the merged save;
//   - in a race (PLAYING / PAUSED / CONTINUE): the live race's save in memory is left alone, but
//     every save() in the race stores the merge, so the stored save never loses the other tab's
//     progress; the first save() after the race (the results save) folds it into memory.
// No reload, no dialog, no per-frame cost: only the storage event and save() do any work. It is
// part of the lazy racer-ui chunk, which main fetches right after boot (0285), and it wraps
// SaveStore.save so main pays no bytes. save-backup's restore writes the key itself and reloads,
// so its guard is untouched; other tabs simply adopt the restored save.

import { mergeSaves, readSave } from './save-merge.js';

// A live room's GRID counts as a race too: the room has already seen your car.
const RACING = new Set(['PLAYING', 'PAUSED', 'CONTINUE', 'GRID']);
// Parked saves of the other racers on this device (= SAVES_KEY in src/racer-saves.js; a unit test
// holds them equal). Another tab writes it only when it switches, adds or forgets a racer, and
// always before it writes that racer's save to the main key.
export const PARKED_KEY = 'outatime88_racer_saves_v1';
const clone = (v) => JSON.parse(JSON.stringify(v));

let started = false;

/**
 * Starts listening. `store` is SaveStore (src/save.js), `state` is GameState, `onFold` repaints
 * the title (best, level chip, initials) after another tab's save is folded in. Idempotent.
 */
export function startSaveSync(store, state, { win = window, onFold } = {}) {
  if (started || !store || !state) return;
  started = true;
  const write = store.save;
  let mem = store.data; // the save object this tab's state belongs to
  let base = clone(mem); // this tab's save as it last matched the stored one
  let theirs = null; // another tab's stored save not yet folded into memory (in a race)
  let detached = false; // another tab switched racer: this tab no longer merges anything
  let timer = 0;
  const racing = () => RACING.has(state.status);
  const stopTimer = () => { if (timer) win.clearInterval(timer); timer = 0; };

  // This tab replaced its save outright (switch racer, forget device, restore a backup code): the
  // new save is the truth, and nothing from before it is merged into it.
  const replaced = () => {
    if (store.data === mem) return;
    mem = store.data;
    base = clone(mem);
    theirs = null;
    stopTimer();
  };

  // Memory ← merge, in place: code that holds SaveStore.data (identity boot) keeps a live object.
  const fold = () => {
    stopTimer();
    const old = store.data, t = theirs;
    theirs = null;
    const merged = mergeSaves(base, old, t);
    // Store the merge unless it *is* what the other tab stored (an idle tab just adopts, so two
    // tabs never echo writes back and forth), then read it back through load(), whose repair
    // (garage, settings, legacy ids) every save gets.
    store.data = merged;
    let fresh = merged;
    let stored = true;
    if (merged !== t) { write.call(store); stored = !store.persistFailed; }
    if (stored) { store.load(); fresh = store.data; }
    store.data = old;
    if (fresh !== old) {
      for (const k of Object.keys(old)) if (!Object.hasOwn(fresh, k)) delete old[k];
      Object.assign(old, fresh);
    }
    // The base is what storage holds: the merge, or still the other tab's save if the write failed.
    base = clone(stored ? old : t);
    // The title's coin count is written when the title opens; an idle tab's title catches up now.
    const coins = win.document && win.document.getElementById('titleTotalWarps');
    if (coins) coins.textContent = `⚡ ${old.fluxCoins}`;
    if (onFold) onFold();
  };

  store.save = function save() {
    replaced();
    if (theirs && !racing()) fold();
    if (!theirs) {
      write.call(store);
      if (!store.persistFailed) base = clone(store.data);
      return;
    }
    // Mid-race with a newer save from another tab: store both tabs' progress, keep the race's own.
    const mine = store.data;
    const out = clone(mergeSaves(base, mine, theirs));
    store.data = out;
    try { write.call(store); } finally { store.data = mine; }
    if (!store.persistFailed) { theirs = out; base = clone(mine); }
  };

  win.addEventListener('storage', (e) => {
    if (detached) return;
    if (e.key === PARKED_KEY) { detached = true; theirs = null; stopTimer(); return; }
    if (e.key !== store.key) return; // another key, or localStorage.clear() (key null)
    const v = readSave(e.newValue); // deleted or junk: keep the save in memory as it is
    if (!v) return;
    replaced();
    theirs = v;
    if (!racing()) fold();
    // A race can end without a save (a live race, quitting from the pause sheet): look once a
    // second, only while a save is waiting, so the title never shows stale coins for long.
    else if (!timer) timer = win.setInterval(() => { if (!theirs) stopTimer(); else if (!racing()) fold(); }, 1000);
  });
  win.__otSaveSync = 1; // tests: the listener is in
}
