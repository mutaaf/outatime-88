// Ask the browser to keep the save (ticket 0336). Coins, cars, best times and the ghost live in
// localStorage, which a browser may clear under storage pressure (and Safari after 7 days away)
// unless the site holds a persistence grant. After the first finished race, from a tap on the
// results card (a user gesture, so Firefox may ask; Chrome decides silently), we call
// navigator.storage.persist() once per install and remember the answer in the save.
// Pure and import-free: the save object and the StorageManager are passed in, so it unit-tests
// on its own. It never throws, never prompts by itself and never shows UI. Imported only by the
// results-focus chunk (inlined there, so neither results-ui nor main grows); the stats sheet's line
// is persistLine in src/career-stats.js.

/** Save field (invariant 6: a new field with a '' default): '' never asked, 'asking' in flight or
 *  cut short, then 'granted' | 'denied' | 'unsupported' | 'error'. */
export const FIELD = 'storagePersist';

/** True when this install has not asked yet. */
export const shouldAsk = (save) => Boolean(save) && !save[FIELD];

/**
 * Asks once. `write` stores the save (SaveStore.save). Resolves to the stored result, or null when
 * this install already asked. The field is set before the first await, so a double tap asks once.
 * No persisted() pre-check: persist() itself resolves true at once, with no prompt, when granted.
 */
export async function askToKeep(save, storage, write = () => {}) {
  if (!shouldAsk(save)) return null;
  const done = (result) => {
    save[FIELD] = result;
    try { write(); } catch { /* a save that cannot be written keeps working in memory */ }
    return result;
  };
  try {
    if (typeof storage?.persist !== 'function') return done('unsupported');
    done('asking');
    return done((await storage.persist()) === true ? 'granted' : 'denied');
  } catch {
    return done('error');
  }
}

/**
 * Wires the results card (`modal`): the first tap on one of its buttons asks, once per install.
 * Capture phase, so it runs inside the tap even when the button's own handler hides the card.
 * `store` is SaveStore ({ data, save() }).
 */
export function wireKeepSave(modal, store) {
  if (!modal || !store) return;
  modal.addEventListener('click', (e) => {
    if (!shouldAsk(store.data) || !(e.target instanceof Element) || !e.target.closest('button')) return;
    askToKeep(store.data, navigator.storage, () => store.save()).catch(() => {});
  }, true);
}
