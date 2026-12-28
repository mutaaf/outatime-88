// Ticket 0387: a pickup's glow never projects wider than 90 px at 1280x720 in the 3D view, and
// draws before cars so a rival beside it always reads over it.
import { describe, it, expect } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { glowScale, GLOW_FRAC, GLOW_ORDER, CAR_ORDER } from '../../src/render3d/glow.js';

/** Real camera: width in px of a camera-facing glow at `c`, sized from `depthOf(c)`. */
function shotWidth(cam, W, H, c, distOf) {
  cam.updateMatrixWorld();
  const fwd = cam.getWorldDirection(new Vector3());
  const right = new Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
  const up = new Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
  const w = 3 * glowScale(1.3, distOf(c, fwd), cam.fov);
  const xs = [];
  for (const sx of [-0.5, 0.5]) for (const sy of [-0.5, 0.5]) {
    const p = c.clone().addScaledVector(right, sx * w).addScaledVector(up, sy * w).project(cam);
    xs.push(((p.x + 1) / 2) * W);
  }
  return Math.max(...xs) - Math.min(...xs);
}
const viewDepth = (c, fwd) => c.clone().sub(CAM_POS).dot(fwd);
const CAM_POS = new Vector3(0, 6, 10);

/** Projected width in px of a `size`-wide plane at `scale`, `dist` away, `h` px tall view. */
const px = (scale, dist, fov, h, size = 3) => (size * scale * h) / (2 * dist * Math.tan((fov * Math.PI) / 360));

describe('pickup glow size cap (0387)', () => {
  it('projects at most 90 px wide at 1280x720 at every distance and FOV', () => {
    for (const fov of [60, 62, 68, 76, 85]) {
      for (const base of [0.9, 1.3]) {
        for (let d = 0.5; d < 1500; d *= 1.07) {
          expect(px(glowScale(base, d, fov), d, fov, 720)).toBeLessThanOrEqual(90 + 1e-9);
        }
      }
    }
  });

  it('the ~150 px close-up the scout saw is now capped', () => {
    // 3 x 1.3 = 3.9 units wide at 60° FOV: 150 px means ~16 units away.
    const d = (3.9 * 720) / (2 * 150 * Math.tan(Math.PI / 6));
    expect(px(1.3, d, 60, 720)).toBeCloseTo(150, 0);
    expect(px(glowScale(1.3, d, 60), d, 60, 720)).toBeCloseTo(90, 6);
  });

  it('is monotonic in distance and leaves far glows at full size', () => {
    let prev = 0;
    for (let d = 0.1; d < 2000; d += 0.7) {
      const s = glowScale(1.3, d, 62);
      expect(s).toBeGreaterThanOrEqual(prev);
      expect(s).toBeLessThanOrEqual(1.3);
      prev = s;
    }
    expect(glowScale(1.3, 200, 62)).toBe(1.3);
    expect(glowScale(0.9, 200, 62)).toBe(0.9);
  });

  it('caps a share of the view height, so a phone gets the same proportion', () => {
    expect(GLOW_FRAC).toBeCloseTo(0.125, 10);
    const d = 5, fov = 80;
    expect(px(glowScale(1.3, d, fov), d, fov, 844) / 844).toBeCloseTo(GLOW_FRAC, 10);
  });

  it('holds with a real camera for glows off the centre of the screen (view depth, not distance)', () => {
    for (const [W, H, fov] of [[1280, 720, 60], [1280, 720, 62], [390, 844, 85]]) {
      const cam = new PerspectiveCamera(fov, W / H, 0.3, 2200);
      cam.position.copy(CAM_POS);
      cam.lookAt(0, 4, -40);
      let edgeHypot = 0;
      for (const depth of [2, 4, 8, 16]) {
        for (const ang of [-0.7, -0.4, 0, 0.4, 0.7]) { // radians off the view axis, sideways
          const c = new Vector3(Math.sin(ang), 0, -Math.cos(ang)).multiplyScalar(depth / Math.cos(ang))
            .applyQuaternion(cam.quaternion).add(CAM_POS);
          const sh = (W / H) * 720; // project at 720 px tall
          if (Math.abs(Math.tan(ang)) > Math.tan((fov * Math.PI) / 360) * (W / H)) continue; // off screen
          expect(shotWidth(cam, sh, 720, c, viewDepth)).toBeLessThanOrEqual(90.01);
          edgeHypot = Math.max(edgeHypot, shotWidth(cam, sh, 720, c, (p) => p.distanceTo(CAM_POS)));
        }
      }
      if (W > H) expect(edgeHypot).toBeGreaterThan(100); // straight-line distance would have overshot
    }
  });

  it('draws glows before cars', () => {
    expect(GLOW_ORDER).toBeLessThan(CAR_ORDER);
    expect(GLOW_ORDER).toBeGreaterThan(0); // after the road and props (renderOrder 0)
  });
});
