/**
 * physics.test.ts — the marble simulation is DETERMINISTIC and CANNOT TUNNEL. Both are
 * load-bearing: determinism makes the sim a fair referee and the same-seed race fair;
 * the no-tunneling bound (speed cap < wall thickness) is what stops the ball teleporting
 * through a wall on a fast frame. Pure — no DOM, no rAF.
 */

import { describe, expect, it } from 'vitest';
import { createGame, substep, HAZARD, type GameState } from '../src/game';
import { solidAt } from '../src/maze';
import { MODES } from '../src/modes';

/** Deepest penetration of the ball centre into ANY solid cell (0 = clear). */
function penetration(s: GameState): number {
  const { x, y } = s.ball;
  let worst = 0;
  const cgx = Math.floor(x);
  const cgy = Math.floor(y);
  for (let gy = cgy - 1; gy <= cgy + 1; gy++) {
    for (let gx = cgx - 1; gx <= cgx + 1; gx++) {
      if (!solidAt(s.maze, gx, gy)) continue;
      const px = x < gx ? gx : x > gx + 1 ? gx + 1 : x;
      const py = y < gy ? gy : y > gy + 1 ? gy + 1 : y;
      const d = Math.hypot(x - px, y - py);
      if (d < HAZARD.BALL_R) worst = Math.max(worst, HAZARD.BALL_R - d);
    }
  }
  return worst;
}

describe('the no-tunneling invariant is structural', () => {
  it('a substep can never move the ball more than a fraction of a wall', () => {
    expect(HAZARD.MAX_V * HAZARD.SUB_DT).toBeLessThan(HAZARD.BALL_R);
  });
});

describe('determinism', () => {
  it('same seed + same tilt sequence → byte-identical trace', () => {
    const mode = MODES.sinkhole;
    const a = createGame(mode, 12345);
    const b = createGame(mode, 12345);
    for (let i = 0; i < 4000; i++) {
      const tilt = { x: Math.sin(i * 0.03), y: Math.cos(i * 0.021) };
      substep(a, tilt);
      substep(b, tilt);
      expect(a.ball.x).toBe(b.ball.x);
      expect(a.ball.y).toBe(b.ball.y);
      expect(a.ball.vx).toBe(b.ball.vx);
      expect(a.ball.vy).toBe(b.ball.vy);
    }
  });

  it('a different seed makes a different maze (and generally a different run)', () => {
    const a = createGame(MODES.scatter, 1);
    const b = createGame(MODES.scatter, 2);
    expect(Array.from(a.maze.solid)).not.toEqual(Array.from(b.maze.solid));
  });
});

describe('gravity + friction', () => {
  it('a held tilt accelerates the ball, and levelling brings it to rest', () => {
    const s = createGame(MODES.dash, 7);
    // Push DOWN an open corridor from the start (pushing into a wall would just stop it).
    const st = s.maze.start;
    const dirs = [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ];
    const open = dirs.find(([dx, dy]) => !solidAt(s.maze, st.gx + dx, st.gy + dy))!;
    for (let i = 0; i < 30; i++) substep(s, { x: open[0], y: open[1] });
    expect(Math.hypot(s.ball.vx, s.ball.vy)).toBeGreaterThan(0.5);
    for (let i = 0; i < 400; i++) substep(s, { x: 0, y: 0 });
    expect(Math.hypot(s.ball.vx, s.ball.vy)).toBeLessThan(0.05);
  });

  it('speed never exceeds the cap even under constant maximum tilt', () => {
    const s = createGame(MODES.dash, 9);
    for (let i = 0; i < 2000; i++) {
      substep(s, { x: 1, y: 1 });
      expect(Math.hypot(s.ball.vx, s.ball.vy)).toBeLessThanOrEqual(HAZARD.MAX_V + 1e-9);
    }
  });
});

describe('the ball never ends up inside a wall', () => {
  for (const id of ['dash', 'sinkhole', 'scatter'] as const) {
    it(`${id}: a marble mashed against the walls never sinks into one`, () => {
      const mode = MODES[id];
      let worst = 0;
      // A wandering, wall-bashing drive over several seeds exercises every corridor edge.
      for (let seed = 700; seed < 706; seed++) {
        const s = createGame(mode, seed);
        let i = 0;
        let tilt = { x: 0, y: 0 };
        while (!s.over && i < 2600) {
          if (i % 5 === 0) tilt = { x: Math.sin(i * 0.05 + seed), y: Math.cos(i * 0.03 + seed) };
          substep(s, tilt);
          worst = Math.max(worst, penetration(s));
          i++;
        }
      }
      expect(worst, `ball penetrated a wall by ${worst.toFixed(4)} in ${id}`).toBeLessThan(0.02);
    });
  }
});
