/**
 * balance.test.ts — MANDATORY (principle #18), adapted for a PARALLEL SAME-SEED RACE.
 * A same-seed race has no seat order, no shared board and no snowball — everyone rolls
 * the identical maze — so "is it still a game on move 4" becomes "is the PUZZLE fair and
 * winnable, and is skill load-bearing". Built and refereed BEFORE the constants were
 * fixed. Asserts, over hundreds of seeds per mode:
 *   · SOLVABLE: a maze-reading bot completes EVERY board, comfortably inside the limit.
 *   · SKILL IS LOAD-BEARING: a blind wanderer almost never completes (a big gap), so the
 *     maze navigation is the game, not decoration.
 *   · FAIR: identical bots on the same seed finish in the IDENTICAL time (determinism),
 *     so no player has a hidden edge — the race is decided by play, not by the board.
 *   · BOUNDED: every run terminates, and the difficulty sits in a sane time band.
 *   · The daily maze is distinct day to day.
 */

import { describe, expect, it } from 'vitest';
import { MODES, MODE_IDS } from '../src/modes';
import { dailySeed } from '../src/seed';
import { runBot, median } from './helpers/sim';

const COUNT: Record<string, number> = { dash: 110, sinkhole: 100, scatter: 70 };

describe('the puzzle is solvable and skill is load-bearing', () => {
  for (const id of MODE_IDS) {
    const mode = MODES[id];
    const N = COUNT[id];
    it(`${id}: a maze-reading bot completes all ${N}, a blind one almost never does`, () => {
      let smartWon = 0;
      let blindWon = 0;
      const times: number[] = [];
      for (let k = 0; k < N; k++) {
        const seed = 10_000 + k * 13;
        const smart = runBot(mode, seed).result;
        if (smart.won) {
          smartWon++;
          times.push(smart.ms);
        }
        if (runBot(mode, seed, { blind: true }).result.won) blindWon++;
      }
      const smartRate = smartWon / N;
      const blindRate = blindWon / N;

      // Every board is completable by a player who reads the maze.
      expect(smartRate, `${id}: only ${smartWon}/${N} solvable by the bot`).toBe(1);
      // Reading the maze vastly beats flailing — the mechanic is load-bearing.
      expect(smartRate - blindRate, `${id}: skill gap too small (blind ${blindRate})`).toBeGreaterThan(0.7);

      // Difficulty sits in a sane band: not instant, comfortably inside the limit.
      const med = median(times);
      expect(med, `${id} median ${Math.round(med)}ms too quick`).toBeGreaterThan(4000);
      expect(med, `${id} median ${Math.round(med)}ms too near the limit`).toBeLessThan(mode.limitMs * 0.72);
      // Even the slowest solve leaves headroom before the DNF clock.
      expect(Math.max(...times)).toBeLessThan(mode.limitMs);
    });
  }
});

describe('the race is fair — the maze gives nobody an edge', () => {
  for (const id of MODE_IDS) {
    it(`${id}: identical players on the same seed finish in the identical time`, () => {
      for (let k = 0; k < 12; k++) {
        const seed = 55_000 + k * 7;
        const a = runBot(MODES[id], seed).result;
        const b = runBot(MODES[id], seed).result;
        expect(b.won).toBe(a.won);
        expect(b.ms, `${id} seed ${seed}: same skill, different time — the race is not fair`).toBe(a.ms);
        expect(b.falls).toBe(a.falls);
      }
    });
  }
});

describe('every run terminates', () => {
  it('no bot run ever fails to reach a game-over within the substep cap', () => {
    for (const id of MODE_IDS) {
      for (let k = 0; k < 40; k++) {
        const r = runBot(MODES[id], 90_000 + k, { blind: k % 2 === 0 }).result;
        expect(r.over, `${id} run ${k} never terminated`).toBe(true);
      }
    }
  });
});

describe('the daily maze changes day to day', () => {
  it('a week of daily seeds are all distinct per mode', () => {
    for (const id of MODE_IDS) {
      const seeds = new Set<number>();
      for (let d = 1; d <= 7; d++) seeds.add(dailySeed(id, `2026-07-0${d}`));
      expect(seeds.size, `${id}: a daily seed repeated within a week`).toBe(7);
    }
  });
});
