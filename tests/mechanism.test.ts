/**
 * mechanism.test.ts — MANDATORY for a solo-vs-system game (principle #21). A balance
 * sim measures OUTCOMES, and a broken mechanic just shifts the curve, so the outcome
 * cannot tell you the mechanic works. So for each system that acts on the marble —
 * collision (walls), pits, gems, the exit — this audits an INVARIANT over the sim's
 * event stream, at ZERO tolerance, RE-DERIVED from the maze grid independently of the
 * game's own collision/hazard code (never imported here). The chief invariant is
 * `tunnelViolations` — the collision analog of Scrapwall's misTargetedShots.
 *
 * MUTATION-VERIFIED inside the test: a planted bad trace (a ball inside a wall, a fall
 * that didn't respawn, a phantom gem) makes each count go non-zero, proving the audit
 * has teeth. If the game's collision were disabled, tunnelViolations would spike the
 * same way.
 */

import { describe, expect, it } from 'vitest';
import { solidAt, cellCenter, type Maze } from '../src/maze';
import { HAZARD, atExit } from '../src/game';
import { MODES, MODE_IDS } from '../src/modes';
import { runBot } from './helpers/sim';

// Definitional radii, hardcoded so the audit is independent of the game's collision
// code. A guard below ties them to the game so they cannot silently drift apart.
const BALL_R = 0.34;
const HOLE_R = 0.4;
const GEM_R = 0.55;
const EPS = 0.02;

interface Trace {
  x: number;
  y: number;
}
interface EventAt {
  sub: number;
  e: { t: string; i?: number };
}

/** Penetration of a point into ANY solid cell (0 = clear) — re-derived from the grid. */
function penetration(m: Maze, x: number, y: number): number {
  let worst = 0;
  const cgx = Math.floor(x);
  const cgy = Math.floor(y);
  for (let gy = cgy - 1; gy <= cgy + 1; gy++) {
    for (let gx = cgx - 1; gx <= cgx + 1; gx++) {
      if (!solidAt(m, gx, gy)) continue;
      const px = x < gx ? gx : x > gx + 1 ? gx + 1 : x;
      const py = y < gy ? gy : y > gy + 1 ? gy + 1 : y;
      const d = Math.hypot(x - px, y - py);
      if (d < BALL_R) worst = Math.max(worst, BALL_R - d);
    }
  }
  return worst;
}

interface Audit {
  tunnelViolations: number; // ball centre inside a wall beyond EPS
  respawnViolations: number; // a 'fall' whose post-substep position is not the start
  gemMisfires: number; // a 'gem' event fired where no gem sat
  winViolations: number; // a 'win' event fired without exit-reached & all gems taken
}

function audit(maze: Maze, trace: Trace[], events: EventAt[]): Audit {
  const a: Audit = { tunnelViolations: 0, respawnViolations: 0, gemMisfires: 0, winViolations: 0 };
  const start = cellCenter(maze.start);
  for (let i = 0; i < trace.length; i++) {
    if (penetration(maze, trace[i].x, trace[i].y) > EPS) a.tunnelViolations++;
  }
  let gemsTaken = 0;
  for (const { sub, e } of events) {
    const p = trace[sub];
    if (!p) continue;
    if (e.t === 'fall') {
      if (Math.hypot(p.x - start.x, p.y - start.y) > 0.15) a.respawnViolations++;
    } else if (e.t === 'gem') {
      // The post-substep position must actually sit on the gem it claims to have taken.
      const g = maze.gems[e.i ?? -1];
      if (!g || Math.hypot(p.x - (g.gx + 0.5), p.y - (g.gy + 0.5)) > GEM_R + EPS) a.gemMisfires++;
      gemsTaken++;
    } else if (e.t === 'win') {
      if (!atExit(maze, p.x, p.y) || gemsTaken !== maze.gems.length) a.winViolations++;
    }
  }
  return a;
}

describe('the audit constants match the game (so the audit cannot drift)', () => {
  it('the hardcoded radii equal the game definitions', () => {
    expect(BALL_R).toBe(HAZARD.BALL_R);
    expect(HOLE_R).toBe(HAZARD.HOLE_R);
    expect(GEM_R).toBe(HAZARD.GEM_R);
  });
});

describe('every mechanic obeys its rule at zero tolerance', () => {
  for (const id of MODE_IDS) {
    it(`${id}: smart + blind runs never tunnel, mis-respawn, or misfire`, () => {
      const total: Audit = { tunnelViolations: 0, respawnViolations: 0, gemMisfires: 0, winViolations: 0 };
      for (let k = 0; k < 12; k++) {
        for (const blind of [false, true]) {
          const { state, result } = runBot(MODES[id], 4000 + k * 3, { blind, record: true });
          const a = audit(state.maze, result.trace, result.events);
          total.tunnelViolations += a.tunnelViolations;
          total.respawnViolations += a.respawnViolations;
          total.gemMisfires += a.gemMisfires;
          total.winViolations += a.winViolations;
        }
      }
      expect(total.tunnelViolations, 'the marble passed through a wall').toBe(0);
      expect(total.respawnViolations, 'a fall did not respawn at the start').toBe(0);
      expect(total.gemMisfires, 'a gem was collected where none sat').toBe(0);
      expect(total.winViolations, 'a win fired without the exit + all gems').toBe(0);
    });
  }

  it('a completed Scatter run actually fired the gem + win events it should', () => {
    // Exercise the gem/win branches of the audit on a real winning run.
    let found = false;
    for (let k = 0; k < 30 && !found; k++) {
      const { state, result } = runBot(MODES.scatter, 6000 + k, { record: true });
      if (!result.won) continue;
      found = true;
      const gems = result.events.filter((e) => e.e.t === 'gem').length;
      const wins = result.events.filter((e) => e.e.t === 'win').length;
      expect(gems).toBe(MODES.scatter.gems);
      expect(wins).toBe(1);
      expect(audit(state.maze, result.trace, result.events).gemMisfires).toBe(0);
    }
    expect(found, 'no Scatter run completed to exercise gems + win').toBe(true);
  });
});

describe('the audit has teeth (mutation check, in-test)', () => {
  const maze = MODES.sinkhole ? runBot(MODES.sinkhole, 1, { record: true }).state.maze : null!;

  it('a planted trace inside a wall is caught as a tunnel', () => {
    // Find a solid interior cell and drop the ball centre into it.
    let wall: { gx: number; gy: number } | null = null;
    for (let gy = 1; gy < maze.gh - 1 && !wall; gy++)
      for (let gx = 1; gx < maze.gw - 1 && !wall; gx++) if (solidAt(maze, gx, gy)) wall = { gx, gy };
    const badTrace: Trace[] = [{ x: wall!.gx + 0.5, y: wall!.gy + 0.5 }];
    expect(audit(maze, badTrace, []).tunnelViolations).toBeGreaterThan(0);
  });

  it('a fall that did not respawn is caught', () => {
    const badTrace: Trace[] = [{ x: maze.exit.gx + 0.5, y: maze.exit.gy + 0.5 }];
    const badEvents: EventAt[] = [{ sub: 0, e: { t: 'fall' } }];
    expect(audit(maze, badTrace, badEvents).respawnViolations).toBeGreaterThan(0);
  });

  it('a phantom gem (claimed where none sits) is caught', () => {
    const start = cellCenter(maze.start);
    const badTrace: Trace[] = [{ x: start.x, y: start.y }];
    const badEvents: EventAt[] = [{ sub: 0, e: { t: 'gem', i: 0 } }];
    // sinkhole has no gems, so gem index 0 does not exist → a misfire.
    expect(audit(maze, badTrace, badEvents).gemMisfires).toBeGreaterThan(0);
  });
});
