// DRIVER LEVEL (0388), pure: one tap sets the race assists that already exist, in one save.
// ROOKIE / DRIVER / PRO write difficulty (0050), pace (0332), rivals (0211), start (0375) and, for
// ROOKIE, coach tips (0201). The level is never stored: levelOf() reads it back off those keys, and
// any other mix reads CUSTOM, so old saves load unchanged. Imported only by the lazy settings panel.

/** Each level's keys, in the values settings.js stores ('timed' start = the key unset). */
export const LEVELS = Object.freeze({
  rookie: Object.freeze({ difficulty: 'easy', pace: '80', rivals: 'fair', start: 'relaxed', coach: true }),
  driver: Object.freeze({ difficulty: 'normal', pace: '100', rivals: 'pack', start: 'timed' }),
  pro: Object.freeze({ difficulty: 'hard', pace: '100', rivals: 'pack', start: 'timed' }),
});
export const LEVEL_IDS = Object.freeze(Object.keys(LEVELS));

/** A copy of a level's keys, or null for anything else. */
export const presetKeys = (level) => (Object.hasOwn(LEVELS, level) ? { ...LEVELS[level] } : null);

// What the game reads each key as when it is unset or junk (settings.js defaults; start: racecall.js).
const read = (s, k) => (k === 'start' ? (s.start === 'relaxed' ? 'relaxed' : 'timed')
  : k === 'coach' ? s.coach !== false
    : s[k] === undefined ? { difficulty: 'normal', pace: '100', rivals: 'pack' }[k] : s[k]);

/** 'rookie' | 'driver' | 'pro' when every key of that level matches, else 'custom'. */
export function levelOf(settings) {
  const s = settings && typeof settings === 'object' ? settings : {};
  for (const id of LEVEL_IDS) if (Object.entries(LEVELS[id]).every(([k, v]) => read(s, k) === v)) return id;
  return 'custom';
}

/** Writes a level's keys onto `settings` (TIMED = start deleted, as the panel stores it). False for an unknown level. */
export function applyLevel(settings, level) {
  const keys = presetKeys(level);
  if (!keys || !settings) return false;
  for (const [k, v] of Object.entries(keys)) {
    if (k === 'start' && v !== 'relaxed') delete settings.start;
    else settings[k] = v;
  }
  return true;
}
