/**
 * contrast.test.ts — MANDATORY (principle #22). "Screenshot it and look" cannot see an
 * invisible game piece. Every colour that carries meaning on the play surface — the
 * walls, the marble, the gems, the pit warning rim, the exit ring, the start pad, the
 * motion trail — is held to the WCAG 2.1 §1.4.11 graphic floor of 3:1 against every
 * surface it is drawn on, and text to the 4.5:1 body floor. Pure, instant, no canvas.
 *
 * Each role also has a SHAPE cue (a pit is a rimmed ring, a gem a diamond, the exit a
 * pulsing ring, the marble a sheened disc), so colour is never the only signal.
 */

import { describe, expect, it } from 'vitest';
import { contrast, luminance, PALETTE } from '../src/palette';

const MIN = 3;
const MIN_TEXT = 4.5;

// The play surface: the dark floor, and the DOM panels. The pit interior is decorative
// depth (its RIM carries the meaning), so it is not a surface roles must contrast with.
const SURFACES = { floor: PALETTE.board, panel: PALETTE.panel, panelDeep: PALETTE.panelDeep } as const;

const ROLES = {
  wall: PALETTE.wall,
  marble: PALETTE.marble,
  gem: PALETTE.gem,
  holeRim: PALETTE.holeRim,
  exit: PALETTE.exit,
  start: PALETTE.start,
  trail: PALETTE.trail,
} as const;

describe('the contrast helper is right', () => {
  it('matches known WCAG values', () => {
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21, 1);
    expect(contrast('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 1);
  });
  it('is symmetric', () => {
    expect(contrast(PALETTE.marble, PALETTE.board)).toBeCloseTo(contrast(PALETTE.board, PALETTE.marble), 6);
  });
});

describe('every meaningful play-surface colour is visible on every surface it sits on', () => {
  for (const [name, col] of Object.entries(ROLES)) {
    for (const [surfName, surf] of Object.entries(SURFACES)) {
      it(`${name} on ${surfName}`, () => {
        const r = contrast(col, surf);
        expect(r, `${col} on ${surf} = ${r.toFixed(2)}:1`).toBeGreaterThanOrEqual(MIN);
      });
    }
  }
});

describe('the pieces are told apart by lightness too (colour-blind safety)', () => {
  it('the marble, gems and exit are not just distinct hues', () => {
    const pairs: Array<[string, string]> = [
      [PALETTE.marble, PALETTE.gem],
      [PALETTE.gem, PALETTE.exit],
      [PALETTE.marble, PALETTE.exit],
    ];
    for (const [a, b] of pairs) {
      const la = luminance(a);
      const lb = luminance(b);
      const ratio = (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
      // Supplementary only — shapes differ too — but keep a real lightness gap.
      expect(ratio, `${a} vs ${b}`).toBeGreaterThanOrEqual(1.1);
    }
  });
});

describe('text is readable on every surface', () => {
  it('body text', () => {
    for (const surf of Object.values(SURFACES)) {
      expect(contrast(PALETTE.text, surf)).toBeGreaterThanOrEqual(MIN_TEXT);
    }
  });
  it('muted text still clears the body floor', () => {
    for (const surf of Object.values(SURFACES)) {
      expect(contrast(PALETTE.textMuted, surf)).toBeGreaterThanOrEqual(MIN_TEXT);
    }
  });
});
