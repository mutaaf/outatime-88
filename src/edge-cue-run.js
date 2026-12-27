// Road-edge cue glue (ticket 0384): its own tiny lazy chunk, fetched by the restart-race chunk that
// race-late loads (race-step and race-late have no room), and stepped from its eraFrame once a frame.
// Off unless Settings → Sound → "Road-edge cue" saved settings.edgeCue = true. Only while a race is
// RACING: time is the race clock, so a paused race, the lights and the menus never tick. Mute and
// a sleeping context silence it. ?debug (`silent`) chooses and counts (GameState.edgeTicks /
// edgePan) but never sounds. Per frame it allocates nothing; a tick adds one buffer source.
import { edgeCue, edgeGap } from './edge-cue.js';

const LEVEL = 0.09, PAN = 0.85;

/** `frame(G)` once a frame. `sound` is the SoundEngine, `settings()` the saved settings. */
export function createEdgeRun(sound, settings, silent = false) {
  let ctx = null, buf = null, gain = null, panner = null, lastT = 0, since = 1;
  function build() {
    ctx = sound.ctx;
    // A 60 ms soft tock: a 420 Hz sine with an octave under it, slower to fade than the 1.6 kHz
    // proximity click, so the two never read as one.
    const n = Math.max(1, Math.round(ctx.sampleRate * 0.06));
    buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) {
      const t = i / ctx.sampleRate;
      data[i] = Math.exp(-t * 70) * Math.min(1, t * 400) * (Math.sin(t * 2 * Math.PI * 420) * 0.6 + Math.sin(t * 2 * Math.PI * 210) * 0.4);
    }
    gain = ctx.createGain();
    panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) { gain.connect(panner); panner.connect(sound.sfxBus); } else gain.connect(sound.sfxBus);
  }
  function tick(side) {
    // A suspended or interrupted context would queue ticks and fire them all at once on resume.
    if (silent || sound.muted || sound.volume <= 0 || !sound.ctx || !sound.sfxBus || sound.ctx.state !== 'running') return;
    try {
      if (ctx !== sound.ctx) build();
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(LEVEL * sound.volume, now);
      // MONO (0303): centred, the side said by pitch, as proximity-cue.js sideRate (a fourth down
      // left, up right; not imported: that module lives in the race-step chunk).
      if (panner) panner.pan.setValueAtTime(sound.mono ? 0 : side * PAN, now);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = sound.mono ? (side < 0 ? 0.75 : 4 / 3) : 1;
      src.connect(gain);
      src.start(now);
    } catch (e) { /* audio is best-effort */ }
  }
  return {
    frame(G) {
      const t = G.raceTime || 0;
      const dt = t - lastT;
      lastT = t;
      since += dt > 0 && dt < 0.25 ? dt : 0; // a new race (the clock went back) or a long stall adds nothing
      // Unlike the proximity tick, warp and agro don't silence it: the wall still clamps and grinds then.
      const s = settings();
      const near = s && s.edgeCue === true && G.status === 'PLAYING' && G.racePhase === 'RACING' ? edgeCue(G.playerX, G.playerVX, G.speed) : 0;
      if (!near || since < edgeGap(near)) return;
      since = 0;
      const side = near < 0 ? -1 : 1;
      G.edgeTicks = (G.edgeTicks || 0) + 1;
      G.edgePan = side;
      tick(side);
    },
  };
}
