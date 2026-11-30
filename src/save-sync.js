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

const RACING = new Set(['PLAYING', 'PAUSED', 'CONTINUE']);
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
  let base = clone(store.data); // this tab's save as it last matched the stored one
  let theirs = null; // another tab's stored save not yet folded into memory (in a race)
  const racing = () => RACING.has(state.status);

  // Memory ← merge, in place: code that holds SaveStore.data (identity boot) keeps a live object.
  const fold = () => {
    const old = store.data, t = theirs;
    theirs = null;
    const merged = mergeSaves(base, old, t);
    // Store the merge unless it *is* what the other tab stored (an idle tab just adopts, so two
    // tabs never echo writes back and forth), then read it back through load(), whose repair
    // (garage, settings, legacy ids) every save gets.
    store.data = merged;
    let fresh = merged;
    if (merged !== t) write.call(store);
    if (merged === t || !store.persistFailed) { store.load(); fresh = store.data; }
    store.data = old;
    if (fresh !== old) {
      for (const k of Object.keys(old)) if (!Object.hasOwn(fresh, k)) delete old[k];
      Object.assign(old, fresh);
    }
    base = clone(old);
    // The title's coin count is written when the title opens; an idle tab's title catches up now.
    const coins = win.document && win.document.getElementById('titleTotalWarps');
    if (coins) coins.textContent = `⚡ ${old.fluxCoins}`;
    if (onFold) onFold();
  };

  store.save = function save() {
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
    if (e.key !== store.key) return; // another key, or localStorage.clear() (key null)
    const v = readSave(e.newValue); // deleted or junk: keep the save in memory as it is
    if (!v) return;
    theirs = v;
    if (!racing()) fold();
  });
}
