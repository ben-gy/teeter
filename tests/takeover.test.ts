/**
 * takeover.test.ts — the host-transfer contract (multiplayer gate #2), the check that
 * would have caught rhythm-relay (which shipped with no onHostChange wiring).
 *
 * Teeter is a PARALLEL SAME-SEED race: every peer rolls its own marble on the identical
 * maze and reaches its OWN game-over (reach the exit, or the clock runs out) with no
 * host help. So host transfer is a pure DISPLAY concern — the thing to prove is exactly
 * that: a non-authoritative peer still finishes, promotion changes nothing, and the
 * results resolve even when the host leaves. A frozen board is the failure.
 */

import { describe, expect, it, vi } from 'vitest';
import { Race, seatOf, createOneShot, type RaceMsg } from '../src/race';
import { MODES } from '../src/modes';
import { createGame } from '../src/game';
import { SmartBot } from '../src/bot';

const MODE = MODES.dash;
const SEED = 4242;

function mk(opts: { seat: number | null; isHost: boolean; names?: string[] }) {
  const sent: RaceMsg[] = [];
  const ends: unknown[] = [];
  const race = new Race({
    mode: MODE,
    seed: SEED,
    selfSeat: opts.seat,
    isHost: opts.isHost,
    names: opts.names ?? ['You', 'Rival', 'Third'],
    deps: {
      send: (m) => sent.push(m),
      onChange: () => {},
      onSelfEnd: (g) => ends.push(g),
    },
  });
  return { race, sent, ends };
}

/** Drive a Race to game-over with the steering bot (or a zero tilt to force a timeout). */
function drive(race: Race, tilt: 'bot' | 'still', maxMs = MODE.limitMs + 2000): void {
  const bot = new SmartBot(race.state.maze);
  let t = 0;
  const dt = 1000 / 60;
  while (!race.state.over && t < maxMs) {
    const g = tilt === 'bot' ? bot.tilt(race.state) : { x: 0, y: 0 };
    race.step(g, dt);
    t += dt;
  }
}

describe('a guest reaches its own game-over without the host', () => {
  it('THE GATE: a non-host peer times out on its own clock and finishes', () => {
    const { race, ends } = mk({ seat: 1, isHost: false });
    expect(race.isHost).toBe(false);
    drive(race, 'still');
    expect(race.state.over, 'the round must be able to END for a guest').toBe(true);
    expect(race.state.reason).toBe('timeout');
    expect(ends).toHaveLength(1);
  });

  it('a guest can roll to the exit and finish, no host involved', () => {
    const { race, ends, sent } = mk({ seat: 0, isHost: false });
    drive(race, 'bot');
    expect(race.state.finished, 'the bot should reach the exit').toBe(true);
    expect(race.state.over).toBe(true);
    expect(ends).toHaveLength(1);
    const final = sent.at(-1)!;
    expect(final.d).toBe(true);
    expect(final.w).toBe(true);
    expect(final.ms).toBeGreaterThan(0);
  });
});

describe('promotion changes nothing about finishing', () => {
  it('a promoted survivor still reaches game over', () => {
    const { race, ends } = mk({ seat: 1, isHost: false });
    race.setHost(true);
    expect(race.isHost).toBe(true);
    drive(race, 'still');
    expect(race.state.over).toBe(true);
    expect(ends).toHaveLength(1);
  });

  it('the end fires exactly once however many steps follow', () => {
    const { race, ends } = mk({ seat: 0, isHost: true });
    drive(race, 'bot');
    for (let i = 0; i < 50; i++) race.step({ x: 1, y: 1 }, 100);
    expect(ends).toHaveLength(1);
  });
});

describe('the results resolve for the room', () => {
  it('everyoneDone becomes true as peers finish or leave', () => {
    const { race } = mk({ seat: 0, isHost: true });
    expect(race.everyoneDone()).toBe(false);
    drive(race, 'bot'); // self done
    expect(race.everyoneDone()).toBe(false);
    race.receive({ d: true, w: true, ms: 8000 }, 1);
    expect(race.everyoneDone()).toBe(false);
    race.peerLeft(2);
    expect(race.everyoneDone(), 'a departed peer must not stall the results').toBe(true);
  });

  it('ranks the fastest winner first, departed peers last', () => {
    const { race } = mk({ seat: 0, isHost: true, names: ['A', 'B', 'C'] });
    drive(race, 'bot'); // A wins at some time tA
    race.receive({ d: true, w: true, ms: 1 }, 1); // B wins instantly (fastest)
    race.receive({ d: true, w: false, ms: MODE.limitMs }, 2); // C DNF
    const order = race.ranked().map((r) => r.name);
    expect(order[0]).toBe('B'); // fastest winner
    expect(order[2]).toBe('C'); // DNF last among the present
  });
});

describe('the wire is validated, never trusted', () => {
  it('a spectator (no seat) cannot play', () => {
    const { race, sent } = mk({ seat: null, isHost: false });
    const before = { ...race.state.ball };
    race.step({ x: 1, y: 1 }, 1000);
    expect(race.state.ball).toEqual(before); // no movement
    expect(sent).toHaveLength(0);
    expect(race.state.over).toBe(false);
  });

  it('a status update for our own seat is ignored', () => {
    const { race } = mk({ seat: 0, isHost: true });
    race.receive({ d: true, w: true, ms: 99 }, 0);
    expect(race.results.get(0)!.finished).toBe(false);
  });
});

describe('the clock is step-driven, not frame-driven', () => {
  it('finishes on step() alone with rAF stubbed out', () => {
    const raf = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation(() => 0);
    const { race, ends } = mk({ seat: 0, isHost: true });
    drive(race, 'still');
    expect(race.state.over).toBe(true);
    expect(ends).toHaveLength(1);
    expect(raf).not.toHaveBeenCalled();
    raf.mockRestore();
  });
});

describe('seat assignment comes from the frozen roster', () => {
  it('indexes the roster and gives nothing to an unknown peer', () => {
    const roster = Array.from({ length: 6 }, (_, i) => ({ id: `p${i}` }));
    expect(seatOf(roster, 'p0')).toBe(0);
    expect(seatOf(roster, 'p5')).toBe(5);
    expect(seatOf(roster, 'nope')).toBeNull();
  });
});

describe('createOneShot cannot be starved by repeated pokes', () => {
  it('poking while pending does not reset the timer — it fires once per window', () => {
    vi.useFakeTimers();
    let fired = 0;
    const shot = createOneShot(1000, () => fired++);
    for (let i = 0; i < 20; i++) {
      shot.poke();
      vi.advanceTimersByTime(10);
    }
    vi.advanceTimersByTime(1000);
    expect(fired).toBe(1);
    shot.poke();
    vi.advanceTimersByTime(1000);
    expect(fired).toBe(2);
    vi.useRealTimers();
  });
});

describe('the race and a bare game share the seed', () => {
  it('the race starts on the same maze as createGame', () => {
    const { race } = mk({ seat: 0, isHost: true });
    const g = createGame(MODE, SEED);
    expect(Array.from(race.state.maze.solid)).toEqual(Array.from(g.maze.solid));
    expect(race.state.maze.exit).toEqual(g.maze.exit);
  });
});
