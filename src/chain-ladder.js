// Near-miss pitch ladder (ticket 0381): each near-miss in a chain rings the coin chime one step
// higher up a major pentatonic scale (8 steps, then it holds at the top), so the player hears
// that the chain is alive without looking at the score plate. The race step owns one ladder,
// rings it where it used to play the plain coin chime, and resets it when the combo falls back
// to x1 (the chain lapsed, a crash, a new race). Lazy: only the race-step chunk imports it.
// Muted and volume 0 stay silent (SoundEngine.sample/playTone check both); it is a pitch change
// on the same voices playCoinPickup uses, so no extra nodes per chime.

const SEMIS = [0, 2, 4, 7, 9, 12, 14, 16]; // C D E G A c d e

/** The ladder step for the nth chime of a chain (n counts from 1): 0..7, holding at 7. */
export function chainStep(n) {
  return n > 1 ? Math.min(7, Math.floor(n) - 1) : 0;
}

/** Playback-rate multiplier for a step (step 0 = the plain chime). */
export function ladderRate(step) {
  return 2 ** (SEMIS[Math.max(0, Math.min(7, step | 0))] / 12);
}

/** One chain's ladder: ring() plays the next step's chime, reset() drops back to the base. */
export function createLadder() {
  let n = 0;
  return {
    ring(sound) {
      const r = ladderRate(chainStep(++n));
      if (sound.sample('coin', r)) return r;
      sound.playTone(587.33 * r, 'square', 0.08, 0.12);
      setTimeout(() => sound.playTone(880 * r, 'square', 0.15, 0.13), 65);
      return r;
    },
    reset() { n = 0; },
  };
}
