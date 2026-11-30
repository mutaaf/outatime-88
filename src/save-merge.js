// Two tabs, one save (ticket 0314): a three-way merge of the save object, pure and import-free so
// it unit-tests on its own. `base` is what this tab last agreed with the stored save, `mine` is
// this tab's save now, `theirs` is the newer save another tab stored. A field only one side changed
// takes that side's value; a field both changed keeps the progress of both:
//   counters (coins, career totals, runs) add both sides' changes to the common base,
//   bests, levels and upgrades keep the higher, lap times the faster, medals the better,
//   lists of owned or seen things are the union, today's missions the later day,
//   preferences (settings, controls, paint, volume…) are this tab's, the one saving last.

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const lap = (t) => (isNum(t) && t > 0 ? t : null);

// Totals that both tabs can add to at once: the merge adds both sides' gains to the base.
const ADD = new Set(['fluxCoins', 'races', 'wins', 'takedowns', 'warps', 'rivalsBeaten', 'runs', 'done']);
// Choices, not progress: on a real conflict this tab's choice stands (whole subtree).
const PREF = new Set([
  'settings', 'controls', 'selectedLevel', 'underglow', 'livery', 'muted', 'volume', 'renderMode',
  'tiltSensitivity', 'initials', 'liveName', 'selected', 'paint',
]);
const MEDALS = ['bronze', 'silver', 'gold'];

/** Deep equality for JSON values (the save is plain JSON). */
export function same(a, b) {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  for (const k of ka) if (!Object.hasOwn(b, k) || !same(a[k], b[k])) return false;
  return true;
}

function both(b, m, t, key, pref) {
  if (key === 'missions' && isObj(m) && isObj(t) && m.day !== t.day) return String(m.day) > String(t.day) ? m : t;
  if (isObj(m) && isObj(t)) {
    const out = {};
    for (const k of new Set([...Object.keys(t), ...Object.keys(m)])) {
      const v = merge(isObj(b) ? b[k] : undefined, m[k], t[k], k, pref);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  if (pref) return m;
  if (Array.isArray(m) && Array.isArray(t)) {
    // A row of lap times (bestLaps): the faster of each lap. Anything else: everything either had.
    if ([...m, ...t].every((x) => x === null || isNum(x)) && (m.length || t.length)) {
      const out = [];
      for (let i = 0; i < Math.max(m.length, t.length); i++) {
        const a = lap(m[i]), c = lap(t[i]);
        out.push(a == null ? c : c == null ? a : Math.min(a, c));
      }
      return out;
    }
    return [...new Set([...t, ...m])];
  }
  if (isNum(m) && isNum(t)) return ADD.has(key) && isNum(b) ? Math.max(0, t + m - b) : Math.max(m, t);
  if (key === 'medal') return MEDALS.indexOf(m) >= MEDALS.indexOf(t) ? m : t;
  if (key === 'onboarded') return Boolean(m || t);
  if (typeof m === 'string' && typeof t === 'string' && /day$/i.test(key)) return m > t ? m : t; // YYYY-MM-DD
  return m;
}

function merge(b, m, t, key, pref) {
  if (t === undefined) return m; // a field the other tab's build doesn't know
  if (m === undefined || same(m, b)) return t;
  if (same(t, b)) return m;
  return both(b, m, t, key, pref || PREF.has(key));
}

/**
 * The save both tabs' progress adds up to. Returns `theirs` itself when this tab changed nothing
 * since `base`, and `mine` itself when the other tab didn't; otherwise a new object that may
 * share sub-objects with either input.
 */
export function mergeSaves(base, mine, theirs) {
  return merge(base, mine, theirs, '', false);
}

/** Another tab's stored value as a save, or null for a deleted, junk or non-save value. */
export function readSave(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  let v;
  try { v = JSON.parse(raw); } catch (e) { return null; }
  return isObj(v) && isNum(v.fluxCoins) && v.fluxCoins >= 0 ? v : null;
}
