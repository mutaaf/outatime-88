// Ticket 0274: on the desktop title the attract road drove the 88 MPH sign under RACE FRIENDS and
// VIEW, so the first screen showed half-read signs beside PLAY. A board face reaching under one of
// the PLAY row's controls now draws nearly gone (TITLE.alpha), easing in over a margin around each.
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { TITLE, titleBox, titleFade, titleClear, onScreen, OVERHEAD, fade, stats } from '../../src/title-row.js';
import { seen } from '../../src/billboards.js';
import { draw2D } from '../../src/billboard-art.js';
import { GameState } from '../../src/state.js';

// The 1280x720 title row as measured on the live build: RACE FRIENDS, PLAY, VIEW.
const view = { left: 0, top: 0, width: 1280, height: 720 };
const ROW = [
  { left: 240, top: 230, right: 447, bottom: 277 }, // RACE FRIENDS
  { left: 461, top: 212, right: 819, bottom: 294 }, // PLAY
  { left: 833, top: 232, right: 1008, bottom: 275 }, // VIEW
];
const ramp = TITLE.ramp * 720;

describe('title row rules (0274)', () => {
  const box = titleBox({ n: 0, r: new Float32Array(12) }, ROW, view);

  it('measures each control as view shares, grown by the ramp, and skips hidden ones', () => {
    expect(box.n).toBe(3);
    expect(box.r[0] * 1280).toBeCloseTo(240 - ramp, 3);
    expect(box.r[3] * 720).toBeCloseTo(277 + ramp, 3);
    const hidden = titleBox({ n: 0, r: new Float32Array(12) }, [null, { left: 0, top: 0, right: 0, bottom: 0 }, ROW[0]], view);
    expect(hidden.n).toBe(1);
    expect(titleBox({ n: 2, r: new Float32Array(12) }, ROW, { width: 0, height: 0 }).n).toBe(0);
  });

  it('a sign under RACE FRIENDS (the 88 MPH board in the scout shot) draws below 0.2', () => {
    // 88 MPH board face: x 290..410, y 270..350, its top edge tucked under the RACE FRIENDS pill.
    expect(titleFade(box, 290, 270, 410, 350, 1280, 720)).toBeLessThan(0.2);
    expect(titleFade(box, 290, 270, 410, 350, 1280, 720)).toBeCloseTo(TITLE.alpha, 5);
  });

  it('any face that touches a control at all is at the floor, even a far one smaller than the ramp', () => {
    expect(titleFade(box, 440, 280, 452, 290, 1280, 720)).toBeCloseTo(TITLE.alpha, 5); // 12 px speck at PLAY's corner
    expect(titleFade(box, 600, 293, 760, 420, 1280, 720)).toBeCloseTo(TITLE.alpha, 5); // 1 px under PLAY's bottom
    expect(titleFade(box, 0, 0, 1280, 720, 1280, 720)).toBeCloseTo(TITLE.alpha, 5);
  });

  it('a face clear of the row (beyond the margin) stays solid', () => {
    expect(titleFade(box, 100, 300 + ramp, 400, 500, 1280, 720)).toBe(1); // below the row
    expect(titleFade(box, 1030, 200, 1270, 400, 1280, 720)).toBe(1);     // right of VIEW
    expect(titleFade(null, 290, 270, 410, 350, 1280, 720)).toBe(1);
    expect(titleFade(box, 290, 270, 290, 350, 1280, 720)).toBe(1);          // empty face
  });

  it('eases across the margin, never popping', () => {
    const at = (gap) => titleFade(box, 300, 277 + gap, 420, 400, 1280, 720); // face top `gap` px below RACE FRIENDS
    expect(at(ramp + 1)).toBe(1);
    const mid = at(ramp / 2);
    expect(mid).toBeGreaterThan(TITLE.alpha);
    expect(mid).toBeLessThan(1);
    expect(at(ramp / 4)).toBeLessThan(mid);
    expect(at(0)).toBeCloseTo(TITLE.alpha, 5);
  });
});

describe('draw2D on the title (0274)', () => {
  const noop = () => {};
  const paint = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop: noop }) : noop), set: () => true });
  const rects = { btnStartRace: ROW[1], btnOpenLive: ROW[0], btnViewMode: ROW[2], canvasContainer: { ...view, right: 1280, bottom: 720 } };
  let onTitle = true, desk = true, phone = false;
  beforeAll(async () => {
    globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return paint; } };
    globalThis.document = {
      body: { classList: { contains: (c) => c === 'on-title' && onTitle } },
      getElementById: (id) => (rects[id] ? { getBoundingClientRect: () => rects[id] } : null),
      createElement: () => { const c = new globalThis.OffscreenCanvas(1, 1); return c; },
    };
  });
  afterAll(() => { delete globalThis.OffscreenCanvas; delete globalThis.document; delete globalThis.matchMedia; GameState.status = undefined; });
  beforeEach(() => { seen.n = 0; onTitle = true; GameState.status = 'TITLE'; desk = true; globalThis.matchMedia = (q) => ({ get matches() { return (q === TITLE.media && desk) || (q === TITLE.phone && phone); } }); phone = false; });

  function fakeCtx() {
    const ops = [];
    const ctx = { globalAlpha: 1, fillStyle: '', imageSmoothingEnabled: false, imageSmoothingQuality: 'low', fillRect() { ops.push(ctx.globalAlpha); }, drawImage() { ops.push(ctx.globalAlpha); } };
    return { ctx, ops };
  }
  // A roadside board left of the road whose face lands under RACE FRIENDS on a 1280 × 720 buffer.
  const under = (now) => {
    const { ctx, ops } = fakeCtx();
    draw2D(ctx, { type: 'BILLBOARD', kind: 'ROADSIDE', slot: 3, cid: '', mv: -1 }, 0, 340, 360, 120, 1280, 720, '2026', seen, now); // face 292..388 × 270..324
    return ops;
  };

  it('leaves a board under the PLAY row out entirely and reports it (0373: no ghost letters)', async () => {
    // The first title board asks for the lazy title-row chunk and draws as before until it is in.
    for (const a of under(5e5)) expect(a).toBe(1);
    await new Promise((r) => setTimeout(r, 0));
    const h0 = stats.hits;
    expect(under(1e6)).toEqual([]); // not a leg, bezel or face
    expect(stats.hits).toBe(h0 + 1);
    expect(stats.alpha).toBe(0);
  });

  it('draws a board clear of the row and wholly on screen solid (0373)', () => {
    const { ctx, ops } = fakeCtx();
    draw2D(ctx, { type: 'BILLBOARD', kind: 'ROADSIDE', slot: 3, cid: '', mv: -1 }, 0, 340, 600, 120, 1280, 720, '2026', seen, 7e6); // face 292..388 × 510..564
    expect(ops.length).toBeGreaterThan(2);
    for (const a of ops) expect(a).toBe(1);
  });

  it('leaves a board cut by the view edge out on any title layout, even a landscape phone (0373)', () => {
    desk = false;
    const { ctx, ops } = fakeCtx();
    draw2D(ctx, { type: 'BILLBOARD', kind: 'ROADSIDE', slot: 3, cid: '', mv: -1 }, 0, 1270, 600, 120, 1280, 720, '2026', seen, 8e6); // face 1222..1318: 38 px off the right
    expect(ops).toEqual([]);
  });

  it('leaves it solid in a race, on a phone or tablet layout, and off the title', () => {
    GameState.status = 'PLAYING';
    for (const a of under(2e6)) expect(a).toBe(1);
    GameState.status = 'TITLE'; desk = false;
    for (const a of under(3e6)) expect(a).toBe(1);
    desk = true; onTitle = false;
    for (const a of under(4e6)) expect(a).toBe(1);
  });

  it('fades it on the portrait phone title too (0279), not on a landscape phone or tablet', () => {
    desk = false; phone = true;
    for (const a of under(5e6)) expect(a).toBeLessThan(0.2);
    phone = false;
    for (const a of under(6e6)) expect(a).toBe(1);
  });
});

describe('portrait phone title (0279)', () => {
  it('uses the query styles.css lays the portrait phone title out with', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync(new URL('../../src/styles.css', import.meta.url), 'utf8');
    expect(css).toContain(`@media ${TITLE.phone}`);
    expect(TITLE.phone).toBe('(max-width: 480px) and (orientation: portrait)'); // landscape phones and tablets keep their title
  });

  it('fades a board under RACE FRIENDS, TILT or VIEW on the 390x844 stack, not in the gaps', () => {
    const v = { left: 0, top: 0, width: 390, height: 844 };
    const stack = [
      { left: 43, top: 333, right: 347, bottom: 417 }, // PLAY
      { left: 90, top: 429, right: 300, bottom: 477 }, // RACE FRIENDS
      { left: 21, top: 489, right: 212, bottom: 533 }, // TILT STEERING
      { left: 218, top: 489, right: 369, bottom: 533 }, // VIEW
    ];
    const box = titleBox({ n: 0, r: new Float32Array(16) }, stack, v);
    expect(box.n).toBe(4);
    expect(titleFade(box, 300, 395, 390, 440, 390, 844)).toBeCloseTo(TITLE.alpha, 5); // right of PLAY, into RACE FRIENDS
    expect(titleFade(box, 10, 500, 60, 520, 390, 844)).toBeCloseTo(TITLE.alpha, 5);   // behind TILT
    expect(titleFade(box, 330, 500, 380, 530, 390, 844)).toBeCloseTo(TITLE.alpha, 5); // behind VIEW
    expect(titleFade(box, 10, 600, 120, 700, 390, 844)).toBe(1);                     // below the stack
    expect(titleFade(box, 10, 120, 120, 280, 390, 844)).toBe(1);                     // above PLAY
  });
});

describe('title boards are clear or gone (0373)', () => {
  const view = { left: 0, top: 0, width: 1280, height: 720 };
  const box = titleBox({ n: 0, r: new Float32Array(12) }, ROW, view);

  it('a face under a control is 0, not a ghost at TITLE.alpha (DAILY CHALLENGE under VIEW at 1280x720)', () => {
    expect(titleClear(box, 900, 250, 1000, 300, 1280, 720, 1, 1)).toBe(0); // under VIEW
    expect(titleClear(box, 300, 260, 400, 320, 1280, 720, 1, 1)).toBe(0);  // under RACE FRIENDS
    expect(titleClear(box, 440, 280, 452, 290, 1280, 720, 1, 1)).toBe(0);  // a far speck at PLAY's corner
    expect(titleClear(box, 600, 294 + ramp / 2, 760, 420, 1280, 720, 1, 1)).toBe(0); // inside the grown margin
  });

  it('a face cut by any edge of the view is 0 (the dark box at the 390x844 phone edge)', () => {
    expect(titleClear(null, 365, 290, 400, 340, 390, 844, 1, 1)).toBe(0); // off the right
    expect(titleClear(null, -4, 600, 60, 640, 390, 844, 1, 1)).toBe(0);   // off the left
    expect(titleClear(null, 100, -2, 160, 40, 390, 844, 1, 1)).toBe(0);   // off the top
    expect(titleClear(null, 100, 820, 160, 850, 390, 844, 1, 1)).toBe(0); // off the bottom
    // With a push-in crop only the middle 1/crop reaches the screen: 1280 / 1.25 = 1024, cut 128 px each side.
    expect(titleClear(null, 100, 400, 200, 450, 1280, 720, 1.25, 1)).toBe(0);
    expect(titleClear(null, 140, 400, 240, 450, 1280, 720, 1.25, 1)).toBe(1);
  });

  it('a face wholly on screen and clear of every control keeps its normal alpha', () => {
    expect(titleClear(box, 100, 300 + ramp, 400, 500, 1280, 720, 1, 1)).toBe(1);
    expect(titleClear(box, 1030, 200, 1270, 400, 1280, 720, 1, 0.35)).toBe(0.35); // a see-through board stays see-through
    expect(titleClear(null, 300, 300, 380, 340, 390, 844, 1, 0.8)).toBe(0.8);
    expect(titleClear(null, 300, 300, 300, 340, 390, 844, 1, 1)).toBe(0); // empty face
  });

  it('an overhead gantry or start arch spanning the view stays up until you pass under it, as before 0373', () => {
    expect(onScreen(-200, 100, 1480, 200, 1280, 720, 1)).toBe(true);   // wider than the view, over the road
    expect(onScreen(-200, -40, 1480, 60, 1280, 720, 1)).toBe(true);    // rising off the top as you near it
    expect(titleClear(null, -200, 100, 1480, 200, 1280, 720, 1, 1)).toBe(1);
    // A roadside board is never wider than 0.28 of the view (0221), so it never counts as overhead.
    expect(OVERHEAD).toBeGreaterThan(0.28 * 1.05);
    expect(onScreen(1222, 500, 1222 + 0.29 * 1280, 560, 1280, 720, 1)).toBe(false);
    // Under a control it still goes (the portrait phone stack sits over the road).
    expect(titleClear(box, 100, 200, 1180, 300, 1280, 720, 1, 1)).toBe(0);
  });

  it('fade() says not drawn (-1) for either case and the normal alpha otherwise', () => {
    // Off the DOM (no document) the row isn't measured: only the edge rule applies.
    expect(fade(1222, 500, 1318, 560, 1280, 720, 1, 0, 1, 1)).toBe(-1);
    expect(fade(292, 500, 388, 560, 1280, 720, 1, 0, 1, 1)).toBe(1);
    expect(fade(292, 500, 388, 560, 1280, 720, 1, 0, 0.35, 1)).toBe(0.35);
  });
});
