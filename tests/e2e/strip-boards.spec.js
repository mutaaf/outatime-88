// The HUD strip stays readable on the grid (ticket 0244): the start gantry stands right over the
// grid and its face used to run behind the track bar, the gap pill and the 0:00.0 timer. A board
// face reaching into the strip now draws see-through there (src/board-fade.js stripFade), easing in
// over STRIP.ramp of the view height so a gantry growing up the screen never pops. The test records
// every board face the road blits during the grid (rect on the road buffer, alpha it is drawn with)
// and maps the strip's on-screen rects onto the buffer itself, so it doesn't trust the game's box.
// Reduced motion keeps the FOV push-in off, so a view share maps straight onto the road buffer.
import { test, expect } from '@playwright/test';
import { APP, watchPage, nextFrames } from './helpers.js';

const RAMP = 0.04; // STRIP.ramp: a face this far into the strip must already be see-through

/** Sample `frames` frames of the grid: every board face drawn overlapping the strip. */
const sampleGrid = (page, frames) => page.evaluate(([n, RAMP]) => new Promise((done) => {
  const g = window.__OT.GameState, T = window.__OT.track();
  const faceImgs = new Set();
  const noteFaces = () => { for (const s of T.liveSegments()) for (const it of s.items) if (it.type === 'BILLBOARD' && it.fc) faceImgs.add(it.fc); };
  let faces = [];
  const P = CanvasRenderingContext2D.prototype, orig = P.drawImage;
  P.drawImage = function (img, ...a) {
    if (a.length === 4 && faceImgs.has(img)) {
      const m = this.getTransform();
      faces.push({ l: a[0], t: a[1], r: a[0] + a[2], b: a[1] + a[3], alpha: this.globalAlpha, rw: this.canvas.width / m.a, rh: this.canvas.height / m.d });
    }
    return orig.call(this, img, ...a);
  };
  const strip = () => {
    const v = document.getElementById('canvasContainer').getBoundingClientRect();
    return ['hudTrack', 'hudTimes'].map((id) => document.getElementById(id).getBoundingClientRect())
      .filter((r) => r.width > 0).map((r) => ({ l: (r.left - v.left) / v.width, t: (r.top - v.top) / v.height, r: (r.right - v.left) / v.width, b: (r.bottom - v.top) / v.height }));
  };
  const out = { grid: 0, under: 0, deep: 0, solid: [] };
  let k = 0;
  noteFaces();
  (function frame() { try {
    if (k % 10 === 0) noteFaces();
    if (g.racePhase === 'START' && g.status === 'PLAYING') {
      out.grid++;
      const ss = strip();
      for (const f of faces) {
        for (const s of ss) {
          if (!(s.l * f.rw < f.r && s.r * f.rw > f.l)) continue;
          const d = Math.min(s.b * f.rh, f.b) - Math.max(s.t * f.rh, f.t); // how far the face reaches in
          if (d <= 0) continue;
          out.under++;
          if (d < RAMP * f.rh) continue; // still easing in: checked by tests/unit/board-fade.test.js
          out.deep++;
          if (f.alpha > 0.36) out.solid.push({ k, alpha: f.alpha, face: [f.l, f.t, f.r, f.b].map(Math.round), strip: [s.l * f.rw, s.t * f.rh, s.r * f.rw, s.b * f.rh].map(Math.round) });
        }
      }
    }
    faces = [];
    if (++k >= n || g.racePhase === 'RACING') { P.drawImage = orig; done(out); } else requestAnimationFrame(frame);
  } catch (e) { P.drawImage = orig; done({ err: String(e) }); } })();
}), [frames, RAMP]);

for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844, touch: true }, { width: 844, height: 390, touch: true }]) {
  test(`no board draws solid behind the HUD strip on the grid at ${vp.width}x${vp.height}`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: !!vp.touch, isMobile: !!vp.touch, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const problems = watchPage(page);
    await page.goto(`${APP}?debug&intro`);
    await page.locator('#btnStartRace').click();
    await page.waitForFunction(() => window.__OT && window.__OT.GameState.racePhase === 'START' && window.__OT.GameState.status === 'PLAYING');
    await page.waitForFunction(() => window.__OT.ads() !== null); // the board art chunk is in
    await nextFrames(page);
    const out = await sampleGrid(page, 90);
    expect(out.err).toBeUndefined();
    expect(out.grid).toBeGreaterThan(5);
    // At 1280x720 the start gantry's face stands up through the strip on the grid (the
    // scout's screenshot); on phones the face stands above the strip or below it, so there the check is only that none is ever solid in it.
    if (vp.width === 1280) expect(out.deep).toBeGreaterThan(0);
    expect(out.solid).toEqual([]);
    if (out.under) expect((await page.evaluate(() => window.__OT.ads().strip.hits))).toBeGreaterThan(0);
    if (vp.width === 1280) {
      // The HUD moves with the window mid-grid: the strip must be measured again, never stale.
      await page.setViewportSize({ width: 1024, height: 768 });
      await nextFrames(page, 4);
      const again = await sampleGrid(page, 30);
      expect(again.err).toBeUndefined();
      expect(again.grid).toBeGreaterThan(5);
      expect(again.solid).toEqual([]);
    }
    expect(problems).toEqual([]);
    await ctx.close();
  });
}

// Ticket 0376: see-through was not enough. At 1280x720 the start gantry's "A NEW ROAD EVERY DAY"
// still read between the track bar and the gap pill, a second line of text under the HUD. Now no
// pixel of a board face lands inside the strip's band at all. The probe diffs the road buffer under
// the band (the on-screen rects' bounding box, mapped onto the buffer by the test) right around each
// face blit; the positive control is that the same blits do paint the buffer outside the band.
const probeBand = (page, frames) => page.evaluate((n) => new Promise((done) => {
  const g = window.__OT.GameState, T = window.__OT.track();
  const faceImgs = new Set();
  const noteFaces = () => { for (const s of T.liveSegments()) for (const it of s.items) if (it.type === 'BILLBOARD' && it.fc) faceImgs.add(it.fc); };
  const band = () => {
    const v = document.getElementById('canvasContainer').getBoundingClientRect();
    const rs = ['hudTrack', 'hudTimes'].map((id) => document.getElementById(id).getBoundingClientRect()).filter((r) => r.width > 0);
    return { l: (Math.min(...rs.map((r) => r.left)) - v.left) / v.width, t: (Math.min(...rs.map((r) => r.top)) - v.top) / v.height,
      r: (Math.max(...rs.map((r) => r.right)) - v.left) / v.width, b: (Math.max(...rs.map((r) => r.bottom)) - v.top) / v.height };
  };
  const out = { grid: 0, faces: 0, inBand: 0, outside: 0 };
  const P = CanvasRenderingContext2D.prototype, orig = P.drawImage;
  const diff = (a, b) => { let c = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 6) c++; return c; };
  let B = null;
  P.drawImage = function (img, ...a) {
    if (!(B && a.length === 4 && faceImgs.has(img))) return orig.call(this, img, ...a);
    const m = this.getTransform(), cw = this.canvas.width, ch = this.canvas.height;
    // The band in device px, 1 px in from its edges (rounding); the face's own rect for the control.
    const bx = Math.ceil(B.l * cw) + 1, by = Math.max(0, Math.ceil(B.t * ch) + 1), bw = Math.floor(B.r * cw) - bx - 1, bh = Math.floor(B.b * ch) - by - 1;
    const fx = Math.max(0, Math.floor(m.a * a[0] + m.e)), fy = Math.max(0, Math.floor(m.d * a[1] + m.f));
    const fw = Math.min(cw, Math.ceil(m.a * (a[0] + a[2]) + m.e)) - fx, fh = Math.min(ch, Math.ceil(m.d * (a[1] + a[3]) + m.f)) - fy;
    const overlaps = bw > 0 && bh > 0 && fw > 0 && fh > 0 && fx < bx + bw && fx + fw > bx && fy < by + bh && fy + fh > by;
    if (!overlaps) return orig.call(this, img, ...a);
    const bandBefore = this.getImageData(bx, by, bw, bh).data, faceBefore = this.getImageData(fx, fy, fw, fh).data;
    const r = orig.call(this, img, ...a);
    out.faces++;
    out.inBand += diff(bandBefore, this.getImageData(bx, by, bw, bh).data);
    out.outside += diff(faceBefore, this.getImageData(fx, fy, fw, fh).data); // includes the band: 0 there
    return r;
  };
  let k = 0;
  noteFaces();
  (function frame() { try {
    if (k % 10 === 0) noteFaces();
    B = g.racePhase === 'START' && g.status === 'PLAYING' ? band() : null;
    if (B) out.grid++;
    if (++k >= n || g.racePhase === 'RACING') { P.drawImage = orig; done(out); } else requestAnimationFrame(frame);
  } catch (e) { P.drawImage = orig; done({ err: String(e) }); } })();
}), frames);

for (const vp of [{ width: 1280, height: 720 }, { width: 844, height: 390, touch: true }, { width: 390, height: 844, touch: true }]) {
  test(`no board face pixel lands in the HUD strip band on the grid at ${vp.width}x${vp.height} (0376)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: !!vp.touch, isMobile: !!vp.touch, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const problems = watchPage(page);
    await page.goto(`${APP}?debug&intro`);
    await page.locator('#btnStartRace').click();
    await page.waitForFunction(() => window.__OT && window.__OT.GameState.racePhase === 'START' && window.__OT.GameState.status === 'PLAYING');
    await page.waitForFunction(() => window.__OT.ads() !== null);
    await nextFrames(page);
    const out = await probeBand(page, 60);
    expect(out.err).toBeUndefined();
    expect(out.grid).toBeGreaterThan(5);
    // At 1280x720 the start gantry's face reaches well into the band on this grid (the scout's
    // screenshot); on phones it only grazes the strip's padding or stands below it, so there the
    // check is only that nothing lands in it.
    if (vp.width === 1280) {
      expect(out.faces).toBeGreaterThan(0);
      expect(out.outside).toBeGreaterThan(0); // ...and those blits do paint (positive control)
      expect(await page.evaluate(() => window.__OT.ads().strip.cut)).toBeGreaterThan(0);
    }
    expect(out.inBand).toBe(0);
    expect(problems).toEqual([]);
    await ctx.close();
  });
}
