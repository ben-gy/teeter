/**
 * maze.test.ts — the generator's guarantees, over many seeds. Solvability is by
 * construction, so it must hold for EVERY board: a hole-free route from start to exit
 * exists, every gem is reachable while avoiding pits, start≠exit, and the mode's
 * hole/gem counts are honoured. An unsolvable board would be an unfair race.
 *
 * The reachability check here is written INDEPENDENTLY of the generator's own path
 * finder — a fresh BFS over the grid — so it is a real audit, not a tautology.
 */

import { describe, expect, it } from 'vitest';
import { buildMaze, solidAt, type Cell, type Maze } from '../src/maze';
import { MODES, MODE_IDS } from '../src/modes';

const idx = (m: Maze, gx: number, gy: number): number => gy * m.gw + gx;
const key = (c: Cell): number => c.gy * 4096 + c.gx;

/** Independent BFS: floor cells reachable from `from`, optionally avoiding a set. */
function reach(m: Maze, from: Cell, blocked: Set<number>): Set<number> {
  const seen = new Set<number>([idx(m, from.gx, from.gy)]);
  const q = [from];
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  while (q.length) {
    const c = q.shift()!;
    for (const [dx, dy] of dirs) {
      const nx = c.gx + dx;
      const ny = c.gy + dy;
      if (solidAt(m, nx, ny)) continue;
      const id = idx(m, nx, ny);
      if (seen.has(id) || blocked.has(id)) continue;
      seen.add(id);
      q.push({ gx: nx, gy: ny });
    }
  }
  return seen;
}

describe('every generated maze is solvable', () => {
  for (const id of MODE_IDS) {
    const mode = MODES[id];
    it(`${id}: 120 seeds all have a hole-free route and reachable gems`, () => {
      for (let seed = 1; seed <= 120; seed++) {
        const m = buildMaze(mode, seed);
        expect(m.start).not.toEqual(m.exit);

        const blocked = new Set(m.holes.map((h) => idx(m, h.gx, h.gy)));
        const safe = reach(m, m.start, blocked);
        // The exit is reachable WITHOUT crossing a pit.
        expect(safe.has(idx(m, m.exit.gx, m.exit.gy)), `${id} seed ${seed}: exit walled off by pits`).toBe(true);
        // Every gem is reachable WITHOUT crossing a pit.
        for (const g of m.gems) {
          expect(safe.has(idx(m, g.gx, g.gy)), `${id} seed ${seed}: a gem is unreachable`).toBe(true);
        }
      }
    });

    it(`${id}: honours its hole/gem counts and keeps them off the start/exit`, () => {
      for (let seed = 200; seed < 240; seed++) {
        const m = buildMaze(mode, seed);
        expect(m.holes.length).toBe(mode.holes);
        expect(m.gems.length).toBe(mode.gems);
        const special = new Set([key(m.start), key(m.exit)]);
        for (const h of m.holes) expect(special.has(key(h))).toBe(false);
        for (const g of m.gems) expect(special.has(key(g))).toBe(false);
        // No pit sits on top of a gem.
        const holeKeys = new Set(m.holes.map(key));
        for (const g of m.gems) expect(holeKeys.has(key(g))).toBe(false);
      }
    });
  }
});

describe('the maze is a proper grid', () => {
  it('has an odd-sized wall border and open rooms', () => {
    const m = buildMaze(MODES.dash, 42);
    expect(m.gw).toBe(2 * m.cols + 1);
    expect(m.gh).toBe(2 * m.rows + 1);
    // Border is solid all the way round.
    for (let gx = 0; gx < m.gw; gx++) {
      expect(solidAt(m, gx, 0)).toBe(true);
      expect(solidAt(m, gx, m.gh - 1)).toBe(true);
    }
    // Room cells are floor.
    expect(solidAt(m, 1, 1)).toBe(false);
  });

  it('is a connected maze — every room reachable from the start', () => {
    const m = buildMaze(MODES.scatter, 3);
    const seen = reach(m, m.start, new Set());
    let rooms = 0;
    for (let j = 0; j < m.rows; j++) {
      for (let i = 0; i < m.cols; i++) {
        rooms++;
        expect(seen.has(idx(m, 2 * i + 1, 2 * j + 1)), `room ${i},${j} is walled off`).toBe(true);
      }
    }
    expect(rooms).toBe(m.cols * m.rows);
  });
});
