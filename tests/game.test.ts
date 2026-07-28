/**
 * game.test.ts — the marble rules as a player experiences them: collect a gem, fall
 * in a pit and respawn at the start, the exit only opens with every gem taken, and
 * the clock runs out into a DNF. Drives the sim from known positions rather than a
 * full run so each rule is isolated.
 */

import { describe, expect, it } from 'vitest';
import { createGame, substep, drainEvents, atExit, HAZARD, type GameState } from '../src/game';
import { cellCenter } from '../src/maze';
import { MODES } from '../src/modes';
import { runBot } from './helpers/sim';

function place(s: GameState, cellX: number, cellY: number): void {
  s.ball.x = cellX + 0.5;
  s.ball.y = cellY + 0.5;
  s.ball.vx = 0;
  s.ball.vy = 0;
}

describe('createGame', () => {
  it('starts the marble on the start pad, nothing collected, clock at 0', () => {
    const s = createGame(MODES.scatter, 5);
    const c = cellCenter(s.maze.start);
    expect(s.ball.x).toBeCloseTo(c.x, 6);
    expect(s.ball.y).toBeCloseTo(c.y, 6);
    expect(s.gemsLeft).toBe(MODES.scatter.gems);
    expect(s.collected.every((c2) => c2 === false)).toBe(true);
    expect(s.elapsedMs).toBe(0);
    expect(s.over).toBe(false);
  });
});

describe('gems', () => {
  it('rolling onto a gem collects it exactly once', () => {
    const s = createGame(MODES.scatter, 11);
    const g = s.maze.gems[0];
    place(s, g.gx, g.gy);
    substep(s, { x: 0, y: 0 });
    const ev = drainEvents(s);
    expect(ev.filter((e) => e.t === 'gem')).toHaveLength(1);
    expect(s.collected[0]).toBe(true);
    expect(s.gemsLeft).toBe(MODES.scatter.gems - 1);
    // Sitting on it again does not double-count.
    substep(s, { x: 0, y: 0 });
    expect(drainEvents(s).some((e) => e.t === 'gem')).toBe(false);
  });
});

describe('pits', () => {
  it('rolling into a pit respawns the marble at the start and counts a fall', () => {
    const s = createGame(MODES.sinkhole, 21);
    const h = s.maze.holes[0];
    place(s, h.gx, h.gy);
    substep(s, { x: 0, y: 0 });
    const ev = drainEvents(s);
    expect(ev.some((e) => e.t === 'fall')).toBe(true);
    expect(ev.some((e) => e.t === 'respawn')).toBe(true);
    expect(s.falls).toBe(1);
    const start = cellCenter(s.maze.start);
    expect(s.ball.x).toBeCloseTo(start.x, 6);
    expect(s.ball.y).toBeCloseTo(start.y, 6);
  });
});

describe('the exit', () => {
  it('does not open until every gem is collected', () => {
    const s = createGame(MODES.scatter, 31);
    place(s, s.maze.exit.gx, s.maze.exit.gy);
    substep(s, { x: 0, y: 0 });
    expect(s.over, 'exit opened with gems still out').toBe(false);
    // Collect them all, then reach the exit.
    for (let i = 0; i < s.maze.gems.length; i++) {
      const g = s.maze.gems[i];
      place(s, g.gx, g.gy);
      substep(s, { x: 0, y: 0 });
    }
    expect(s.gemsLeft).toBe(0);
    place(s, s.maze.exit.gx, s.maze.exit.gy);
    substep(s, { x: 0, y: 0 });
    expect(s.finished).toBe(true);
    expect(s.reason).toBe('win');
  });

  it('a mode with no gems opens the exit immediately', () => {
    const s = createGame(MODES.dash, 41);
    place(s, s.maze.exit.gx, s.maze.exit.gy);
    expect(atExit(s.maze, s.ball.x, s.ball.y)).toBe(true);
    substep(s, { x: 0, y: 0 });
    expect(s.finished).toBe(true);
  });
});

describe('the clock', () => {
  it('running out of time ends the round as a DNF', () => {
    const s = createGame(MODES.dash, 51);
    const zero = { x: 0, y: 0 };
    const steps = Math.ceil(MODES.dash.limitMs / 1000 / HAZARD.SUB_DT) + 5;
    for (let i = 0; i < steps && !s.over; i++) substep(s, zero);
    expect(s.over).toBe(true);
    expect(s.dnf).toBe(true);
    expect(s.reason).toBe('timeout');
    expect(s.finished).toBe(false);
  });

  it('a bot actually finishes well inside the limit (objective is completable)', () => {
    const { result } = runBot(MODES.dash, 5);
    expect(result.won).toBe(true);
    expect(result.ms).toBeLessThan(MODES.dash.limitMs);
  });
});
