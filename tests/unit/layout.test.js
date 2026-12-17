import { describe, it, expect } from 'vitest';
import { hudMode, overlaySlots } from '../../src/layout.js';

describe('hudMode', () => {
  it('uses the compact HUD on phones in both orientations and small tablets', () => {
    for (const [w, h] of [[390, 844], [360, 640], [430, 932], [844, 390], [932, 430], [768, 1024]]) {
      expect(hudMode(w, h), `${w}x${h}`).toBe('compact');
    }
  });
  it('keeps the full HUD on desktops and large tablets', () => {
    for (const [w, h] of [[1280, 720], [1024, 768], [1920, 1080], [1366, 1024]]) {
      expect(hudMode(w, h), `${w}x${h}`).toBe('full');
    }
  });
});

describe('overlaySlots', () => {
  it('stacks messages below the HUD with the telemetry pill under them', () => {
    const s = overlaySlots(60, 700);
    expect(s.message).toBeGreaterThan(60);
    expect(s.telemetry).toBeGreaterThan(s.message);
    expect(s.fork).toBeGreaterThan(s.telemetry);
  });
  it('pulls the fork banner up when the controls are close, but never above the telemetry slot', () => {
    const s = overlaySlots(60, 200);
    expect(s.fork).toBeLessThanOrEqual(200);
    expect(s.fork).toBeGreaterThanOrEqual(s.telemetry);
  });
  it('lifts the fork cards to the message lane under the HUD on short landscape views (0364)', () => {
    // 844x390: HUD bottom 92, controls from 250. The car's roof starts ~185-210 px down, so the
    // cards (~28 px tall) must sit right under the HUD, not in the old 202 px band over the car.
    for (const h of [320, 360, 375, 390, 414, 430]) {
      const s = overlaySlots(92, 250, h);
      expect(s.fork, `${h} px tall`).toBe(s.message);
      expect(s.fork).toBeGreaterThan(92);
    }
  });
  it('keeps the fork slot where it was on taller views (0364)', () => {
    for (const [hud, ctl, h] of [[122, 844, 844], [124, 720, 720], [92, 480, 480], [60, 200, 431]]) {
      expect(overlaySlots(hud, ctl, h), `${h} px tall`).toEqual(overlaySlots(hud, ctl));
    }
  });
});
