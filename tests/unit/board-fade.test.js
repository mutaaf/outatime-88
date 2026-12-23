// Boards never hide what you race (ticket 0203): a board whose face covers a car, obstacle or
// pickup drawn further up the road this frame draws see-through, and eases back once clear.
import { describe, it, expect, beforeEach, beforeAll, afterAll } from 'vitest';
import { BOARD_FADE, STRIP, covers, boardAlpha, stripBox, stripFade } from '../../src/board-fade.js';
import { stripBand } from '../../src/strip-cut.js';
import { NARROW, narrow, narrowFade, narrowGone } from '../../src/narrow-board.js';
import { seen, noteSeen } from '../../src/billboards.js';
import { draw2D, SPEC, applyManifest, debug } from '../../src/billboard-art.js';
import { GameState } from '../../src/state.js';

/** A 2D context stand-in: records the alpha every fill and blit is made with. */
function fakeCtx() {
  const ops = [];
  const ctx = {
    globalAlpha: 1, fillStyle: '', imageSmoothingEnabled: false, imageSmoothingQuality: 'low',
    fillRect() { ops.push(ctx.globalAlpha); },
    drawImage() { ops.push(ctx.globalAlpha); },
    // Clipping (0376): the path's rects, every clip set and the save/restore depth.
    path: [], clips: [], depth: 0,
    save() { ctx.depth++; }, restore() { ctx.depth--; },
    beginPath() { ctx.path = []; }, rect(...a) { ctx.path.push(a); },
    clip(rule) { ctx.clips.push({ rule, rects: ctx.path.slice(), t: ctx.t }); },
    canvas: { width: 2560, height: 1440 }, t: 'draw',
    getTransform() { return ctx.t; }, setTransform(...a) { ctx.t = a.length === 1 ? a[0] : a.join(','); },
  };
  return { ctx, ops };
}

describe('board fade rules', () => {
  beforeEach(() => { seen.n = 0; });

  it('finds a noted rect that overlaps, and nothing that only lies beside or touches', () => {
    noteSeen(100, 100, 140, 130);
    noteSeen(300, 50, 340, 90);
    expect(covers(seen, 120, 110, 200, 200)).toBe(0);  // a car's corner under the board
    expect(covers(seen, 310, 0, 400, 60)).toBe(1);
    expect(covers(seen, 140, 100, 200, 130)).toBe(-1); // edge to edge is not behind
    expect(covers(seen, 0, 0, 99, 99)).toBe(-1);
    expect(covers(seen, 150, 0, 290, 400)).toBe(-1);    // in the gap between the two
  });

  it('ignores specks too far off to read and stops noting at the cap', () => {
    noteSeen(10, 10, 17, 17);
    expect(seen.n).toBe(0);
    for (let i = 0; i < 200; i++) noteSeen(i, 0, i + 10, 10);
    expect(seen.n).toBe(96);
  });

  it('is see-through while something is behind, solid again after the ease-back', () => {
    expect(boardAlpha(0)).toBe(BOARD_FADE.alpha);
    expect(BOARD_FADE.alpha).toBeLessThanOrEqual(0.4);
    expect(boardAlpha(BOARD_FADE.back / 2)).toBeGreaterThan(BOARD_FADE.alpha);
    expect(boardAlpha(BOARD_FADE.back / 2)).toBeLessThan(1);
    expect(boardAlpha(BOARD_FADE.back)).toBe(1);
    expect(boardAlpha(Infinity)).toBe(1);
  });
});

describe('draw2D with a car behind the board', () => {
  // Faces paint into an OffscreenCanvas; here one whose context swallows every call.
  const noop = () => {};
  const paint = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop: noop }) : noop), set: () => true });
  beforeAll(() => { globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return paint; } }; });
  afterAll(() => { delete globalThis.OffscreenCanvas; });

  // A gantry over the road: roadW 200 → face 340 px wide, centred at x 640, its bottom 160 px
  // above the road row at y 500.
  const roadW = 200, x = 640, roadY = 500;
  const w = SPEC.GANTRY.w * roadW, h = w / SPEC.GANTRY.aspect, bottom = roadY - SPEC.GANTRY.lift * roadW;
  const draw = (item, now) => { const { ctx, ops } = fakeCtx(); draw2D(ctx, item, 0, x, roadY, roadW, 1280, 720, '1985', seen, now); return { ctx, ops }; };
  const gantry = () => ({ type: 'BILLBOARD', kind: 'GANTRY', slot: 4, cid: '', mv: -1 });

  beforeEach(() => { seen.n = 0; });

  it('draws the whole board solid when nothing further up the road is under its face', () => {
    noteSeen(x - 30, roadY - 40, x + 30, roadY); // a car on the road under the gantry, not behind its face
    const { ctx, ops } = draw(gantry(), 1000);
    expect(ops.length).toBeGreaterThan(2);
    for (const a of ops) expect(a).toBe(1);
    expect(ctx.globalAlpha).toBe(1);
  });

  it('draws every part of it see-through when a rival sits behind its face, then restores the alpha', () => {
    noteSeen(x - 20, bottom - h / 2 - 12, x + 20, bottom - h / 2 + 12); // a rival up the road, inside the face
    const { ctx, ops } = draw(gantry(), 1000);
    expect(ops.length).toBeGreaterThan(2);
    for (const a of ops) expect(a).toBeCloseTo(BOARD_FADE.alpha, 5);
    expect(ctx.globalAlpha).toBe(1);
  });

  it('fades a roadside board too when a car up the bend sits behind it', () => {
    const rs = { type: 'BILLBOARD', kind: 'ROADSIDE', slot: 8, cid: '', mv: -1 };
    const bx = x + 1.58 * roadW, rw = SPEC.ROADSIDE.w * roadW, rh = rw / SPEC.ROADSIDE.aspect, rb = roadY - SPEC.ROADSIDE.lift * roadW;
    const { ctx, ops } = fakeCtx();
    noteSeen(bx - rw / 2 - 30, rb - rh / 2, bx - rw / 2 + 10, rb - rh / 2 + 20); // its corner over the board's left edge
    draw2D(ctx, rs, 0, bx, roadY, roadW, 1280, 720, '1985', seen, 1000);
    for (const a of ops) expect(a).toBeCloseTo(BOARD_FADE.alpha, 5);
    seen.n = 0;
    noteSeen(bx - rw / 2 - 50, rb - rh / 2, bx - rw / 2 - 5, rb - rh / 2 + 20); // just clear of it
    const solid = fakeCtx();
    draw2D(solid.ctx, { type: 'BILLBOARD', kind: 'ROADSIDE', slot: 12, cid: '', mv: -1 }, 0, bx, roadY, roadW, 1280, 720, '1985', seen, 1000);
    for (const a of solid.ops) expect(a).toBe(1);
  });

  it('counts no ad view while the face is see-through', () => {
    applyManifest({ v: 1, campaigns: [] });
    const prev = GameState.status;
    GameState.status = 'PLAYING';
    try {
      const item = gantry(), n0 = debug().impressions;
      for (let t = 0; t <= 2000; t += 100) {
        seen.n = 0;
        noteSeen(x - 20, bottom - h / 2 - 12, x + 20, bottom - h / 2 + 12);
        draw(item, 5000 + t);
      }
      expect(debug().impressions).toBe(n0);
      // The same board in plain view for two seconds counts once.
      const clear = { ...gantry(), slot: 20 }; // a fresh board: never faded
      for (let t = 0; t <= 2000; t += 100) { seen.n = 0; draw(clear, 9000 + t); }
      expect(debug().impressions).toBe(n0 + 1);
    } finally { GameState.status = prev; }
  });

  it('eases back to solid once the road behind it is clear', () => {
    const item = gantry();
    noteSeen(x - 20, bottom - h / 2 - 12, x + 20, bottom - h / 2 + 12);
    draw(item, 1000);
    seen.n = 0;
    const mid = draw(item, 1000 + BOARD_FADE.back * 500).ops;
    for (const a of mid) { expect(a).toBeGreaterThan(BOARD_FADE.alpha); expect(a).toBeLessThan(1); }
    for (const a of draw(item, 1000 + BOARD_FADE.back * 1000 + 1).ops) expect(a).toBe(1);
  });
});

// Ticket 0242: the fork cue's cards are read like something drawn behind the board, so a gantry
// or roadside board under SKY-LOOP / TUNNEL draws see-through and the cue is the one text there.
describe('draw2D under the fork cue (0242)', () => {
  const noop = () => {};
  const paint = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop: noop }) : noop), set: () => true });
  beforeAll(() => { globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return paint; } }; });
  afterAll(() => { delete globalThis.OffscreenCanvas; GameState.forkBox = null; GameState.status = undefined; GameState.reducedMotion = undefined; });
  beforeEach(() => { seen.n = 0; GameState.status = 'PLAYING'; GameState.reducedMotion = true; });

  // The same gantry as above: face x 470..810, y 255..340 (bezel from ~247) on a 1280 × 720 buffer (not racing, so no crop).
  const roadW = 200, x = 640, roadY = 500;
  const draw = (now) => { const { ctx, ops } = fakeCtx(); draw2D(ctx, { type: 'BILLBOARD', kind: 'GANTRY', slot: 4, cid: '', mv: -1 }, 0, x, roadY, roadW, 1280, 720, '1985', seen, now); return ops; };
  const cue = (t, b) => { GameState.forkBox = { n: 2, r: Float32Array.of(0.38, t / 720, 0.49, b / 720, 0.52, t / 720, 0.6, b / 720) }; };

  it('draws see-through while a cue card sits over its face', () => {
    cue(230, 260);
    const ops = draw(5000);
    expect(ops.length).toBeGreaterThan(2);
    for (const a of ops) expect(a).toBeCloseTo(BOARD_FADE.alpha, 5);
    expect(debug().cue.hits).toBeGreaterThan(0);
  });

  it('stays solid with the cue clear of it, or with no cue up', () => {
    cue(200, 240); // above the face
    for (const a of draw(9000)) expect(a).toBe(1);
    GameState.forkBox = { n: 0, r: new Float32Array(8) };
    for (const a of draw(13000)) expect(a).toBe(1);
  });

  it('stays solid once the race is over: the title attract road and results draw on', () => {
    cue(230, 260);
    for (const st of ['GAMEOVER', 'TITLE', undefined]) {
      GameState.status = st;
      for (const a of draw(17000 + 4000 * ['GAMEOVER', 'TITLE', undefined].indexOf(st))) expect(a).toBe(1);
    }
  });
});

describe('the HUD strip (0244)', () => {
  // The strip as 1280 × 720 view shares: track bar 225..1060 × 20..45, times 540..735 × 66..100.
  const view = { left: 0, top: 0, width: 1280, height: 720 };
  const box = stripBox({ n: 0, r: new Float32Array(8) }, [
    { left: 225, top: 20, right: 1060, bottom: 45 }, { left: 540, top: 66, right: 735, bottom: 100 },
  ], view);
  const ramp = STRIP.ramp * 720;

  it('measures each element as view shares, padded, and skips missing or empty ones', () => {
    expect(box.n).toBe(2);
    expect(box.r[3] * 720).toBeCloseTo(45 + STRIP.pad, 4);
    expect(box.r[4] * 1280).toBeCloseTo(540 - STRIP.pad, 4);
    const b2 = stripBox({ n: 0, r: new Float32Array(8) }, [null, { left: 5, top: 5, right: 5, bottom: 9 }], view);
    expect(b2.n).toBe(0);
    expect(stripBox({ n: 3, r: new Float32Array(8) }, [{ left: 0, top: 0, right: 9, bottom: 9 }], { width: 0, height: 0 }).n).toBe(0);
  });

  it('leaves a face below the strip, or beside it, solid', () => {
    expect(stripFade(box, 400, 120, 880, 240, 1280, 720)).toBe(1); // below
    expect(stripFade(box, 1100, 0, 1270, 200, 1280, 720)).toBe(1); // beside: under the speed card's column
    expect(stripFade(null, 400, 0, 880, 240, 1280, 720)).toBe(1);
  });

  it('a face reaching well into the strip draws at the see-through alpha', () => {
    expect(stripFade(box, 230, -20, 1050, 120, 1280, 720)).toBeCloseTo(STRIP.alpha, 5); // above and through it
    expect(stripFade(box, 600, 0, 700, 104, 1280, 720)).toBeCloseTo(STRIP.alpha, 5);
  });

  it('eases with how far a straddling face reaches in, never popping', () => {
    const bottom = 104; // the times box's padded bottom edge
    const at = (d) => stripFade(box, 600, bottom - d, 700, 300, 1280, 720);
    expect(at(-1)).toBe(1);
    expect(at(0)).toBeGreaterThan(0.999);
    const half = at(ramp / 2);
    expect(half).toBeCloseTo(1 - (1 - STRIP.alpha) / 2, 5);
    expect(at(1)).toBeGreaterThan(0.97);
    expect(at(ramp)).toBeCloseTo(STRIP.alpha, 5);
    let prev = 1;
    for (let d = -1; d <= ramp * 2; d += 1) { const f = at(d); expect(f).toBeLessThanOrEqual(prev); expect(prev - f).toBeLessThan(0.05); prev = f; }
  });

  it('eases as a face slides in from the side too (steering, a bend), never popping', () => {
    // Deep in the times box's height band (66..100), sliding right across its left edge at 536.
    const at = (ox) => stripFade(box, 300, 60, 536 + ox, 300, 1280, 720); // below the track bar (padded to 49)
    expect(at(-1)).toBe(1);
    expect(at(ramp / 2)).toBeCloseTo(1 - (1 - STRIP.alpha) / 2, 5);
    expect(at(ramp)).toBeCloseTo(STRIP.alpha, 5);
    let prev = 1;
    for (let ox = -1; ox <= ramp * 2; ox += 1) { const f = at(ox); expect(f).toBeLessThanOrEqual(prev); expect(prev - f).toBeLessThan(0.05); prev = f; }
  });

  it('bounds the whole strip as one band on the road buffer (0376), mapped like the fade', () => {
    const out = new Float32Array(4);
    expect(stripBand(box, 1280, 720, 1, out)).toBe(true);
    // Track bar and times together, padded: the gap between them (the old ghost line) is inside.
    expect([...out].map((v) => Math.round(v))).toEqual([225 - STRIP.pad, 20 - STRIP.pad, 1060 + STRIP.pad, 100 + STRIP.pad]);
    const crop = 1.1, sw = 1280 / crop, sh = 720 / crop, cx = (1280 - sw) / 2, cy = (720 - sh) * 0.46;
    stripBand(box, 1280, 720, crop, out);
    expect(out[0]).toBeCloseTo(cx + ((225 - STRIP.pad) / 1280) * sw, 2);
    expect(out[3]).toBeCloseTo(cy + ((100 + STRIP.pad) / 720) * sh, 2);
    expect(stripBand(null, 1280, 720, 1, out)).toBe(false);
    expect(stripBand({ n: 0, r: new Float32Array(8) }, 1280, 720, 1, out)).toBe(false);
  });

  it('maps through the FOV push-in crop', () => {
    // At crop 1.1 the view shows the middle of the buffer: the strip's bottom (104 / 720 of the
    // view) lands lower on the buffer, at cy + share × sh.
    const crop = 1.1, sh = 720 / crop, cy = (720 - sh) * 0.46, y = cy + (104 / 720) * sh;
    expect(stripFade(box, 600, y + 1, 700, 300, 1280, 720, crop)).toBe(1);
    expect(stripFade(box, 600, y - ramp, 700, 300, 1280, 720, crop)).toBeLessThan(0.5);
  });
});

describe('draw2D reaching into the HUD strip (0244)', () => {
  const noop = () => {};
  const paint = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop: noop }) : noop), set: () => true });
  beforeAll(() => { globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return paint; } }; });
  afterAll(() => { delete globalThis.OffscreenCanvas; GameState.hudStrip = null; GameState.forkBox = null; GameState.status = undefined; GameState.reducedMotion = undefined; });
  beforeEach(() => { seen.n = 0; GameState.status = 'PLAYING'; GameState.reducedMotion = true; GameState.forkBox = null; });

  // The gantry from above: face x 470..810, y 255..340 (bezel from ~247) on a 1280 × 720 buffer.
  const roadW = 200, x = 640, roadY = 500;
  let last = null;
  const draw = (now, item = { type: 'BILLBOARD', kind: 'GANTRY', slot: 5, cid: '', mv: -1 }) => { const { ctx, ops } = fakeCtx(); last = ctx; draw2D(ctx, item, 0, x, roadY, roadW, 1280, 720, '1985', seen, now); return ops; };
  const stripAt = (t, b) => { GameState.hudStrip = { n: 1, r: Float32Array.of(0.2, t / 720, 0.8, b / 720, 0, 0, 0, 0) }; };

  it('a face under the strip draws see-through; no pixel of it at full alpha', () => {
    for (const st of ['PLAYING', 'PAUSED', 'GRID']) {
      GameState.status = st;
      stripAt(200, 300);
      const ops = draw(5000);
      expect(ops.length).toBeGreaterThan(2);
      for (const a of ops) expect(a).toBeCloseTo(STRIP.alpha, 5);
    }
    expect(debug().strip.hits).toBeGreaterThan(0);
  });

  it('no glyph is drawn inside the strip band at all: the face is clipped out of it (0376)', async () => {
    stripAt(200, 300);
    draw(5000); // the first board fetches the title-row chunk that holds the cut
    await import('../../src/title-row.js'); await new Promise((r) => setTimeout(r, 0));
    expect(draw(5000).length).toBeGreaterThan(2);
    // One evenodd clip: everything (well past the buffer) minus the band, set before the board and taken back after.
    expect(last.clips.length).toBe(1);
    expect(last.clips[0].rule).toBe('evenodd');
    const [outer, band] = last.clips[0].rects;
    expect(outer[0]).toBeLessThanOrEqual(0); expect(outer[1]).toBeLessThanOrEqual(0);
    expect(outer[0] + outer[2]).toBeGreaterThanOrEqual(1280); expect(outer[1] + outer[3]).toBeGreaterThanOrEqual(720);
    expect(band.map((v) => Math.round(v))).toEqual([256, 200, 768, 100]); // x 256..1024, y 200..300
    expect(last.clips[0].t).toBe('2,0,0,2,0,0'); // in the flat buffer space: a set piece's roll never turns the hole
    expect(last.t).toBe('draw'); // and the drawing transform is put back for the board
    expect(last.depth).toBe(0);
    expect(debug().strip.cut).toBeGreaterThan(0);
  });

  it('stays solid with the strip above it, or once the race is over', () => {
    stripAt(20, 100);
    for (const a of draw(9000)) expect(a).toBe(1);
    expect(last.clips).toEqual([]); // clear of the strip: drawn exactly as before, no clip
    stripAt(200, 300);
    for (const st of ['GAMEOVER', 'TITLE', undefined]) {
      GameState.status = st;
      for (const a of draw(13000)) expect(a).toBe(1);
    }
  });
});

// Ticket 0366: on a portrait phone a board is either clearly a board or gone, never a giant
// washed-out band over the vanishing point.
describe('narrow views (0366)', () => {
  it('leaves out a board wider than the cap on a view narrower than 500 px, at any alpha', () => {
    const vw = 390, cap = NARROW.maxW * vw;
    expect(narrowGone(0, cap + 1, 1, vw)).toBe(true);
    expect(narrowGone(-100, 490, 1, vw)).toBe(true);   // the start arch spanning the screen
    expect(narrowGone(100, 100 + cap - 1, 1, vw)).toBe(false);
    // The FOV push-in shows the buffer's middle 1/crop, so a face just under the cap in the buffer is over it on screen.
    expect(narrowGone(100, 100 + cap - 5, 1, vw, 1.1)).toBe(true);
  });

  it('leaves out a faint board over the road centre, keeps a solid one and one off to the side', () => {
    const vw = 390;
    expect(narrowGone(120, 270, BOARD_FADE.alpha, vw)).toBe(true);   // see-through over a car: gone
    expect(narrowGone(120, 270, 0.2, vw)).toBe(true);
    expect(narrowGone(120, 270, NARROW.solid, vw)).toBe(false);      // clearly a board
    expect(narrowGone(120, 270, 1, vw)).toBe(false);
    expect(narrowGone(280, 380, 0.3, vw)).toBe(false);               // fading at the edge, beside the road
    expect(narrowGone(10, 110, 0.3, vw)).toBe(false);
  });

  it('dims a board growing towards the cap instead of popping it, and never past solid', () => {
    const vw = 390, at = (share) => narrowFade(0, share * vw, vw);
    expect(at(0.3)).toBe(1);
    expect(at(NARROW.ease)).toBe(1);
    const mid = at((NARROW.ease + NARROW.maxW) / 2);
    expect(mid).toBeLessThan(1);
    expect(mid).toBeGreaterThan(NARROW.solid);
    expect(at(NARROW.maxW)).toBeCloseTo(NARROW.solid, 5);
    expect(at(NARROW.maxW + 0.01)).toBe(0);
    for (let k = 0.5; k <= 0.6; k += 0.005) expect(at(k)).toBeLessThanOrEqual(at(k - 0.005));
    expect(narrowFade(0, 3 * 1280, 1280)).toBe(1);
  });

  it('changes nothing on views 500 px and wider', () => {
    for (const vw of [500, 844, 1280]) {
      expect(narrowGone(-vw, vw * 2, 0.35, vw)).toBe(false);
      expect(narrowGone(0, vw, 0.2, vw, 1.1)).toBe(false);
    }
  });

  describe('draw2D on a 390 × 844 race view', () => {
    const noop = () => {};
    const paint = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop: noop }) : noop), set: () => true });
    const x = 195, roadY = 420;
    const arch = (slot) => ({ type: 'BILLBOARD', kind: 'START_ARCH', slot, cid: '', mv: -1 });
    const draw = (item, roadW, rw = 390, rh = 844, now = 1000) => { const { ctx, ops } = fakeCtx(); draw2D(ctx, item, 0, x, roadY, roadW, rw, rh, '1985', seen, now); return ops; };

    beforeAll(async () => {
      globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return paint; } };
      // The rule is lazy (it rides in the title-row chunk): the first board drawn fetches it, and until
      // it lands that board draws as before.
      GameState.status = 'PLAYING';
      draw(arch(29), 150);
      await import('../../src/title-row.js');
      for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
    });
    afterAll(() => { delete globalThis.OffscreenCanvas; GameState.status = 'TITLE'; GameState.reducedMotion = undefined; });
    beforeEach(() => { seen.n = 0; GameState.status = 'PLAYING'; GameState.reducedMotion = true; });

    it('does not draw an arch wider than 60% of the view, and counts it as left out', () => {
      const n0 = narrow.gone;
      expect(draw(arch(30), 150)).toEqual([]); // face 285 px of 390
      expect(narrow.gone).toBe(n0 + 1);
    });

    it('draws an arch nearing the cap dimmed, but never faint enough to ghost', () => {
      const roadW = 0.55 * 390 / SPEC.START_ARCH.w; // face 55% of the view
      const ops = draw(arch(35), roadW);
      expect(ops.length).toBeGreaterThan(2);
      for (const a of ops) { expect(a).toBeLessThan(1); expect(a).toBeGreaterThanOrEqual(NARROW.solid); }
    });

    it('draws a narrower arch solid, and leaves it out rather than ghosting it over a car', () => {
      const roadW = 50, w = SPEC.START_ARCH.w * roadW, h = w / SPEC.START_ARCH.aspect, bottom = roadY - SPEC.START_ARCH.lift * roadW;
      const solid = draw(arch(31), roadW);
      expect(solid.length).toBeGreaterThan(2);
      for (const a of solid) expect(a).toBe(1);
      noteSeen(x - 10, bottom - h / 2 - 6, x + 10, bottom - h / 2 + 6); // a rival behind its face
      const c0 = narrow.covered;
      expect(draw(arch(32), roadW)).toEqual([]);
      expect(narrow.covered).toBe(c0 + 1);
    });

    it('draws the same arch see-through as before on a wide view', () => {
      const roadW = 150, w = SPEC.START_ARCH.w * roadW, h = w / SPEC.START_ARCH.aspect, bottom = roadY - SPEC.START_ARCH.lift * roadW;
      expect(draw(arch(33), roadW, 1280, 720).every((a) => a === 1)).toBe(true);
      noteSeen(x - 10, bottom - h / 2 - 6, x + 10, bottom - h / 2 + 6);
      const ops = draw(arch(34), roadW, 1280, 720);
      expect(ops.length).toBeGreaterThan(2);
      for (const a of ops) expect(a).toBeCloseTo(BOARD_FADE.alpha, 5);
    });
  });
});
