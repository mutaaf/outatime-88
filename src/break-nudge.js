// Stretch-break nudge (ticket 0317), pure and import-free. Race time adds up in memory for this
// tab only (never saved, never sent): once it passes each half hour, the next results card says
// so once. The glue is src/break-nudge-run.js, in the results-focus chunk.

export const BREAK_MS = 30 * 60 * 1000;

/** Whole half hours in `ms` of racing (0 under 30 min; junk reads as 0). */
export function breakTier(ms) {
  return typeof ms === 'number' && Number.isFinite(ms) && ms > 0 ? Math.floor(ms / BREAK_MS) : 0;
}

/** add(ms) of race time; due() is true once each time the total crosses another half hour
 * (pending() + seen() split it, for a line that may be closed before it is shown). */
export function createBreakNudge() {
  let total = 0, shown = 0;
  return {
    add(ms) { if (typeof ms === 'number' && Number.isFinite(ms) && ms > 0) total += ms; },
    /** True while a half hour has been crossed that no card has shown yet (no change). */
    pending() { return breakTier(total) > shown; },
    /** The line was seen: wait for the next half hour. */
    seen() { shown = Math.max(shown, breakTier(total)); },
    due() {
      if (!this.pending()) return false;
      this.seen();
      return true;
    },
    get total() { return total; },
  };
}

/** The results line: the half hours raced, and that nothing is lost by stopping. */
export const breakLine = (ms) => `${breakTier(ms) * 30} MIN OF RACING — STRETCH BREAK? YOUR PROGRESS IS SAVED`;
