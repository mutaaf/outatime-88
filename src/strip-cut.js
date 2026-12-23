// Ticket 0376: see-through (0244, src/board-fade.js stripFade) was not enough for the start gantry
// at 1280x720: its big letters still read between the track bar and the gap pill, a second line of
// text under the HUD. A face reaching into the strip is clipped out of the strip's whole band (the
// bounding box of its padded elements, so the gap between them too); the rest of the face keeps
// stripFade's see-through. Pure but for the clip, in the lazy title-row chunk: board art rides with
// the 3D view, whose budget has no room. Until the chunk lands (a frame or two) boards draw as before.

const band = new Float32Array(4); // reused every frame

/** The strip `box`'s bounding band on a road buffer `vw` × `vh`, mapped as stripFade does (the view
 *  shows the buffer's middle 1/`crop`), into `out` [l, t, r, b]; false with no box. */
export function stripBand(box, vw, vh, crop = 1, out = band) {
  if (!box || !box.n) return false;
  const sw = vw / crop, sh = vh / crop, cx = (vw - sw) * 0.5, cy = (vh - sh) * 0.46, a = box.r;
  out[0] = out[1] = Infinity; out[2] = out[3] = -Infinity;
  for (let i = 0, k = 0; i < box.n; i++, k += 4) {
    out[0] = Math.min(out[0], cx + a[k] * sw); out[1] = Math.min(out[1], cy + a[k + 1] * sh);
    out[2] = Math.max(out[2], cx + a[k + 2] * sw); out[3] = Math.max(out[3], cy + a[k + 3] * sh);
  }
  return true;
}

/** Save `ctx` and clip the strip's band out of it (everything well past the buffer, minus the band,
 *  evenodd). True if it did: the caller restores after the board. The HUD is fixed to the screen,
 *  so the band is clipped in the buffer's flat space (canvas px / `vw`), not under a set piece's
 *  roll or a screen shake (src/render/scene.js), then the drawing transform is put back. That
 *  costs one DOMMatrix, only for a board reaching into the strip (a frame's one or two at most). */
export function cut(ctx, box, vw, vh, crop) {
  if (!stripBand(box, vw, vh, crop)) return false;
  ctx.save();
  const m = ctx.getTransform();
  ctx.setTransform(ctx.canvas.width / vw, 0, 0, ctx.canvas.height / vh, 0, 0);
  ctx.beginPath();
  ctx.rect(-vw, -vh, vw * 3, vh * 3);
  ctx.rect(band[0], band[1], band[2] - band[0], band[3] - band[1]);
  ctx.clip('evenodd');
  ctx.setTransform(m);
  return true;
}
