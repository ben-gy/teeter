/**
 * tilt.test.ts — the PURE sensor derivation (principle #23). Browser automation cannot
 * physically tilt a phone, so the whole gyro contract is proven here: calibration to a
 * neutral pose, the gamma→x / beta→y mapping, the dead zone, clamping, and the screen-
 * orientation rotation. The live gyro source does nothing but read angles and call this.
 */

import { describe, expect, it } from 'vitest';
import { tiltFromOrientation, clampVector } from '../src/tilt';

const NEUTRAL = { beta: 0, gamma: 0 };

describe('neutral pose', () => {
  it('holding at the neutral pose is zero gravity', () => {
    const t = tiltFromOrientation({ beta: 0, gamma: 0 }, NEUTRAL);
    expect(t.x).toBeCloseTo(0, 6);
    expect(t.y).toBeCloseTo(0, 6);
  });
  it('calibration re-zeros: the neutral pose is wherever you are holding it', () => {
    const held = { beta: 30, gamma: -10 };
    const t = tiltFromOrientation(held, held);
    expect(t.x).toBeCloseTo(0, 6);
    expect(t.y).toBeCloseTo(0, 6);
  });
});

describe('direction mapping', () => {
  it('tilting right (gamma up) rolls the marble right (+x)', () => {
    const t = tiltFromOrientation({ beta: 0, gamma: 20 }, NEUTRAL);
    expect(t.x).toBeGreaterThan(0);
    expect(t.y).toBeCloseTo(0, 6);
  });
  it('tilting the far edge down (beta up) rolls it away (+y)', () => {
    const t = tiltFromOrientation({ beta: 20, gamma: 0 }, NEUTRAL);
    expect(t.y).toBeGreaterThan(0);
    expect(t.x).toBeCloseTo(0, 6);
  });
  it('is relative to the neutral pose, not the absolute angle', () => {
    const neutral = { beta: 40, gamma: 40 };
    const t = tiltFromOrientation({ beta: 40, gamma: 60 }, neutral);
    expect(t.x).toBeGreaterThan(0);
    expect(t.y).toBeCloseTo(0, 6);
  });
});

describe('clamp + dead zone', () => {
  it('a large tilt saturates at magnitude 1, never beyond', () => {
    const t = tiltFromOrientation({ beta: 200, gamma: 200 }, NEUTRAL);
    expect(t.x).toBeLessThanOrEqual(1);
    expect(t.y).toBeLessThanOrEqual(1);
    expect(t.x).toBeCloseTo(1, 6);
    expect(t.y).toBeCloseTo(1, 6);
  });
  it('a tiny wobble inside the dead zone reads as zero', () => {
    const t = tiltFromOrientation({ beta: 0.8, gamma: 0.8 }, NEUTRAL, { range: 28, deadZone: 0.1 });
    expect(t.x).toBe(0);
    expect(t.y).toBe(0);
  });
  it('just outside the dead zone ramps from ~0, not a jump', () => {
    const dz = 0.1;
    const range = 28;
    const t = tiltFromOrientation({ beta: 0, gamma: range * (dz + 0.001) }, NEUTRAL, { range, deadZone: dz });
    expect(t.x).toBeGreaterThan(0);
    expect(t.x).toBeLessThan(0.05);
  });
});

describe('screen orientation is applied', () => {
  it('at 90° a right tilt becomes screen-down', () => {
    const p = tiltFromOrientation({ beta: 0, gamma: 20 }, NEUTRAL, { screenAngle: 90 });
    expect(p.y).toBeGreaterThan(0);
    expect(p.x).toBeCloseTo(0, 6);
  });
  it('at 180° everything inverts', () => {
    const p = tiltFromOrientation({ beta: 20, gamma: 20 }, NEUTRAL, { screenAngle: 180 });
    expect(p.x).toBeLessThan(0);
    expect(p.y).toBeLessThan(0);
  });
  it('rotation preserves magnitude', () => {
    const a = tiltFromOrientation({ beta: 15, gamma: 10 }, NEUTRAL, { screenAngle: 0 });
    const b = tiltFromOrientation({ beta: 15, gamma: 10 }, NEUTRAL, { screenAngle: 270 });
    expect(Math.hypot(b.x, b.y)).toBeCloseTo(Math.hypot(a.x, a.y), 6);
  });
});

describe('clampVector (joystick/keys → unit disc)', () => {
  it('leaves a sub-unit vector alone', () => {
    const v = clampVector(0.3, -0.4);
    expect(v.x).toBeCloseTo(0.3, 6);
    expect(v.y).toBeCloseTo(-0.4, 6);
  });
  it('clamps a diagonal of two 1s to magnitude 1', () => {
    const v = clampVector(1, 1);
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(1, 6);
  });
});
