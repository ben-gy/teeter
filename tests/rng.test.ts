/**
 * rng.test.ts — the P2P-sync determinism invariant (principle: shared randomness). Two
 * peers fed the same lobby seed must build the byte-identical maze, or a same-seed race
 * is two different games. The maze IS the whole sync surface — nothing else crosses the
 * wire — so this is the test that keeps a race fair.
 */

import { describe, expect, it } from 'vitest';
import { makeRng } from '@ben-gy/game-engine/rng';
import { buildMaze } from '../src/maze';
import { MODES, MODE_IDS } from '../src/modes';

describe('the PRNG is deterministic', () => {
  it('the same seed yields the same stream', () => {
    const a = makeRng(1234);
    const b = makeRng(1234);
    for (let i = 0; i < 200; i++) expect(a()).toBe(b());
  });
  it('different seeds diverge', () => {
    const a = makeRng(1);
    const b = makeRng(2);
    let same = 0;
    for (let i = 0; i < 50; i++) if (a() === b()) same++;
    expect(same).toBeLessThan(5);
  });
});

describe('two peers build the identical maze from the same seed', () => {
  for (const id of MODE_IDS) {
    it(`${id}: solid grid, start, exit, holes and gems all match`, () => {
      for (const seed of [1, 42, 9999, 2_000_000_000]) {
        const a = buildMaze(MODES[id], seed);
        const b = buildMaze(MODES[id], seed);
        expect(Array.from(a.solid)).toEqual(Array.from(b.solid));
        expect(a.start).toEqual(b.start);
        expect(a.exit).toEqual(b.exit);
        expect(a.holes).toEqual(b.holes);
        expect(a.gems).toEqual(b.gems);
      }
    });
  }
});
