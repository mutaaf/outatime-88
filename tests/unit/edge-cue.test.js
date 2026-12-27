import { describe, it, expect } from 'vitest';
// Road-edge cue (ticket 0384): the pure rule and its glue.
import { EDGE, edgeCue, edgeGap } from '../../src/edge-cue.js';
import { createEdgeRun } from '../../src/edge-cue-run.js';
import { FakeAudioContext } from './fake-audio.js';

const at = (f) => f * EDGE.wall; // a fraction of the way from the middle to the wall line

describe('edgeCue', () => {
  it('points at the near wall, and only past the outer lanes', () => {
    expect(edgeCue(at(0.9), 0, 60)).toBeGreaterThan(0);
    expect(edgeCue(-at(0.9), 0, 60)).toBeLessThan(0);
    expect(edgeCue(0, 0, 60)).toBe(0);
    expect(edgeCue(0.48, 0, 60)).toBe(0); // driving the outer lane is not a warning
    expect(edgeCue(-0.48, 0.3, 60)).toBe(0);
  });

  it('grows as the gap closes and is 1 against the wall', () => {
    const a = edgeCue(0.58, 0, 60), b = edgeCue(0.65, 0, 60), c = edgeCue(EDGE.wall, 0, 60);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(c).toBe(1);
    expect(edgeCue(-EDGE.wall, -0.2, 60)).toBe(-1); // grinding (vx at 0 or into it) stays on
  });

  it('is quiet pulling away from the wall, under 20 mph, and on junk', () => {
    expect(edgeCue(0.65, -0.3, 60)).toBe(0);
    expect(edgeCue(-0.65, 0.3, 60)).toBe(0);
    expect(edgeCue(0.65, 0.3, 60)).toBeGreaterThan(0); // toward it
    expect(edgeCue(0.65, 0, 19.9)).toBe(0);
    expect(edgeCue(0.65, 0, 20)).toBeGreaterThan(0);
    for (const bad of [[NaN, 0, 60], [undefined, 0, 60], [0.65, 0, NaN], [0.65, 0, undefined], ['x', 0, 60], [Infinity, 0, 60]]) {
      expect(edgeCue(...bad), String(bad)).toBe(0);
    }
    expect(edgeCue(0.65, NaN, 60)).toBeGreaterThan(0); // an unknown rate doesn't hide the wall
  });

  it('ticks faster closer in, never under 0.2 s apart', () => {
    expect(edgeGap(0.1)).toBeGreaterThan(edgeGap(0.9));
    expect(edgeGap(1)).toBeGreaterThan(0.2);
    expect(edgeGap(-1)).toBe(edgeGap(1));
    expect(edgeGap(5)).toBe(edgeGap(1));
  });
});

describe('createEdgeRun', () => {
  const engine = (over = {}) => {
    const ctx = new FakeAudioContext();
    return { ctx, sfxBus: ctx.createGain(), muted: false, volume: 0.8, mono: false, ...over };
  };
  const game = (over = {}) => ({ status: 'PLAYING', racePhase: 'RACING', raceTime: 0, playerX: at(0.9), playerVX: 0, speed: 60, ...over });
  /** Run `secs` of race clock at 60 fps; returns the race time of every tick. */
  const run = (cue, G, secs, fps = 60) => {
    const times = [];
    for (let i = 0; i < secs * fps; i++) {
      G.raceTime += 1 / fps;
      const n = G.edgeTicks || 0;
      cue.frame(G);
      if ((G.edgeTicks || 0) > n) times.push(G.raceTime);
    }
    return times;
  };
  const on = { edgeCue: true };

  it('ticks panned to the wall at 0.9 of the way, none in the middle', () => {
    const se = engine();
    const G = game();
    const cue = createEdgeRun(se, () => on);
    expect(run(cue, G, 2).length).toBeGreaterThan(2);
    expect(G.edgePan).toBe(1);
    const panner = se.ctx.nodes.find((n) => n.kind === 'panner');
    expect(panner.pan.value).toBeGreaterThan(0);
    expect(se.ctx.edges.some(([a, b]) => a === panner && b === se.sfxBus)).toBe(true);
    expect(new Set(se.ctx.started.map((s) => s.node.buffer)).size).toBe(1); // one voice, built once
    G.playerX = -at(0.9);
    run(cue, G, 1);
    expect(G.edgePan).toBe(-1);
    expect(panner.pan.value).toBeLessThan(0);
    const n = se.ctx.started.length;
    G.playerX = 0;
    expect(run(cue, G, 2)).toEqual([]);
    expect(se.ctx.started.length).toBe(n);
  });

  it('speeds up as the gap closes and never plays more than 5 in any 1 s window', () => {
    const far = run(createEdgeRun(engine(), () => on), game({ playerX: 0.57 }), 3).length;
    const near = run(createEdgeRun(engine(), () => on), game({ playerX: EDGE.wall }), 3).length;
    expect(near).toBeGreaterThan(far);
    for (const fps of [30, 60, 144, 240]) {
      const times = run(createEdgeRun(engine(), () => on), game({ playerX: EDGE.wall }), 4, fps);
      for (let i = 5; i < times.length; i++) expect(times[i] - times[i - 5], `${fps} fps`).toBeGreaterThan(1);
    }
  });

  it('is silent off (the default), muted, paused, not racing, under 20 mph, and in ?debug', () => {
    const cases = [
      [engine(), {}, game()], // unset = off
      [engine(), { edgeCue: false }, game()],
      [engine({ muted: true }), on, game()],
      [engine({ volume: 0 }), on, game()],
      [engine(), on, game({ status: 'PAUSED' })],
      [engine(), on, game({ racePhase: 'START' })],
      [engine(), on, game({ racePhase: 'FINISHED' })],
      [engine(), on, game({ speed: 15 })],
    ];
    for (const [se, s, G] of cases) {
      run(createEdgeRun(se, () => s), G, 2);
      expect(se.ctx.started).toHaveLength(0);
    }
    // A paused race's clock stands still: no time, no ticks, even with the rule on.
    const se = engine();
    const G = game();
    const cue = createEdgeRun(se, () => on);
    run(cue, G, 1);
    const n = se.ctx.started.length;
    for (let i = 0; i < 120; i++) cue.frame(G);
    expect(se.ctx.started.length).toBe(n);
    // ?debug: chooses and counts, never sounds.
    const quiet = engine();
    const Gq = game();
    expect(run(createEdgeRun(quiet, () => on, true), Gq, 1).length).toBeGreaterThan(0);
    expect(quiet.ctx.started).toHaveLength(0);
    const asleep = engine();
    asleep.ctx.state = 'suspended';
    run(createEdgeRun(asleep, () => on), game(), 1);
    expect(asleep.ctx.started).toHaveLength(0);
    expect(() => run(createEdgeRun({ ctx: null, sfxBus: null, muted: false, volume: 1 }, () => on), game(), 1)).not.toThrow();
    expect(() => run(createEdgeRun(engine(), () => undefined), game(), 1)).not.toThrow();
  });

  it('MONO: centred, the left wall pitched down and the right wall up', () => {
    const se = engine({ mono: true });
    const G = game({ playerX: -at(0.9) });
    const cue = createEdgeRun(se, () => on);
    run(cue, G, 1);
    const panner = se.ctx.nodes.find((n) => n.kind === 'panner');
    expect(panner.pan.value).toBe(0);
    const left = se.ctx.started.at(-1).node.playbackRate.value;
    G.playerX = at(0.9);
    run(cue, G, 1);
    const right = se.ctx.started.at(-1).node.playbackRate.value;
    expect(left).toBeLessThan(1);
    expect(right).toBeGreaterThan(1);
    // Stereo keeps the one pitch.
    const st = engine();
    run(createEdgeRun(st, () => on), game({ playerX: -at(0.9) }), 1);
    expect(st.ctx.started.at(-1).node.playbackRate.value).toBe(1);
  });

});
