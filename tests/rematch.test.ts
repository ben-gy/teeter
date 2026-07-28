/**
 * rematch.test.ts — live-P2P contract gate #3, the protocol half. "Play again"
 * versions rounds INSIDE the living room. Pins: exactly one round starts on a shared
 * vote, with one seed, one frozen roster and one host; the host's MODE travels
 * frozen; duplicates/stale starts are ignored; a departed voter is dropped not waited
 * for; and a promoted host can run the rematch. Uses the in-memory bus — tests
 * DECISIONS, not transport.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRounds, type RoundInfo, type Rounds } from '@ben-gy/game-engine/rematch';
import { Bus } from './helpers/bus';

interface Opts {
  mode: string;
}
interface Peer {
  id: string;
  rounds: Rounds;
  got: RoundInfo[];
  opts: Opts;
}

let bus: Bus;

function seat(id: string, mode: string): Peer {
  const net = bus.join(id);
  const peer: Peer = { id, rounds: null as unknown as Rounds, got: [], opts: { mode } };
  peer.rounds = createRounds({
    net,
    playerName: id.toUpperCase(),
    minPlayers: 2,
    roundOpts: () => peer.opts,
    onRound: (info) => peer.got.push(info),
  });
  return peer;
}

function tick(ms: number): void {
  for (let t = 0; t < ms; t += 250) {
    vi.advanceTimersByTime(250);
    bus.flush();
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0.4242424242);
  bus = new Bus();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('both peers vote, exactly one round starts', () => {
  it('same round number, same seed, same frozen roster, one host', () => {
    const a = seat('a', 'dash');
    const b = seat('b', 'sinkhole');
    bus.flush();
    tick(5000);

    a.rounds.vote();
    b.rounds.vote();
    bus.flush();
    tick(2000);

    expect(a.got).toHaveLength(1);
    expect(b.got).toHaveLength(1);
    const [ra, rb] = [a.got[0], b.got[0]];
    expect(ra.round).toBe(1);
    expect(rb.round).toBe(1);
    expect(rb.seed, 'a same-seed race with two seeds is two different mazes').toBe(ra.seed);
    expect(rb.players).toEqual(ra.players);
    expect(ra.players.map((p) => p.id)).toEqual(['a', 'b']);
    expect([ra.isHost, rb.isHost]).toEqual([true, false]);
    expect([ra.seated, rb.seated]).toEqual([true, true]);
  });

  it("the HOST's mode travels frozen, and the guest's local pick is ignored", () => {
    const a = seat('a', 'dash');
    const b = seat('b', 'sinkhole');
    bus.flush();
    tick(5000);

    a.rounds.vote();
    b.rounds.vote();
    bus.flush();
    tick(2000);

    expect(a.got[0].opts).toEqual({ mode: 'dash' });
    expect(b.got[0].opts, 'the guest played its own mode — a different maze').toEqual({ mode: 'dash' });
  });

  it('the guest can see what the host has chosen before the round starts', () => {
    const a = seat('a', 'scatter');
    const b = seat('b', 'dash');
    bus.flush();
    tick(2000);
    expect(b.rounds.state().hostOpts).toEqual({ mode: 'scatter' });
    expect(a.rounds.state().hostOpts).toEqual({ mode: 'scatter' });
  });
});

describe('rounds are monotonic', () => {
  function playRound(a: Peer, b: Peer): void {
    a.rounds.vote();
    b.rounds.vote();
    bus.flush();
    tick(2000);
  }

  it('a duplicate start for the round already playing is a no-op', () => {
    const a = seat('a', 'dash');
    const b = seat('b', 'dash');
    bus.flush();
    tick(5000);
    playRound(a, b);
    expect(b.got).toHaveLength(1);

    bus.inject('a', 'rs', { round: 1, seed: 999, roster: [{ id: 'a', name: 'A' }], opts: {} }, 'b');
    bus.flush();
    expect(b.got).toHaveLength(1);
    expect(b.got[0].seed).not.toBe(999);
  });

  it('a stale start from an earlier round cannot rewind a peer', () => {
    const a = seat('a', 'dash');
    const b = seat('b', 'dash');
    bus.flush();
    tick(5000);
    playRound(a, b);
    a.rounds.finish();
    b.rounds.finish();
    tick(5000);
    playRound(a, b);
    expect(b.got.map((r) => r.round)).toEqual([1, 2]);

    bus.inject('a', 'rs', { round: 1, seed: 7, roster: [], opts: {} }, 'b');
    bus.flush();
    expect(b.got.map((r) => r.round)).toEqual([1, 2]);
    expect(b.rounds.state().round).toBe(2);
  });

  it('two peers pressing at the same instant still start one round', () => {
    const a = seat('a', 'dash');
    const b = seat('b', 'dash');
    bus.flush();
    tick(5000);
    a.rounds.vote();
    b.rounds.vote();
    b.rounds.go();
    a.rounds.go();
    bus.flush();
    tick(2000);
    expect(a.got).toHaveLength(1);
    expect(b.got).toHaveLength(1);
    expect(b.got[0].round).toBe(1);
  });
});

describe('a peer who leaves is dropped, not waited for', () => {
  it('the frozen roster excludes them and the round starts anyway', () => {
    const a = seat('a', 'dash');
    const b = seat('b', 'dash');
    const c = seat('c', 'dash');
    bus.flush();
    tick(5000);

    c.rounds.vote();
    bus.flush();
    bus.leave('c');
    bus.flush();

    a.rounds.vote();
    b.rounds.vote();
    bus.flush();
    tick(6000);

    expect(a.got).toHaveLength(1);
    expect(a.got[0].players.map((p) => p.id)).toEqual(['a', 'b']);
    expect(b.got[0].players).toEqual(a.got[0].players);
  });
});

describe('a promoted host can still run the rematch', () => {
  it('the survivor starts round 2 with the right number and its own opts', () => {
    const a = seat('a', 'dash');
    const b = seat('b', 'scatter');
    const c = seat('c', 'dash');
    bus.flush();
    tick(5000);

    a.rounds.vote();
    b.rounds.vote();
    c.rounds.vote();
    bus.flush();
    tick(2000);
    expect(a.got).toHaveLength(1);

    a.rounds.finish();
    b.rounds.finish();
    c.rounds.finish();

    a.rounds.destroy();
    bus.leave('a');
    bus.setHost('b');
    bus.flush();
    tick(5000);

    b.rounds.vote();
    c.rounds.vote();
    bus.flush();
    tick(6000);

    expect(b.got.map((r) => r.round)).toEqual([1, 2]);
    expect(c.got.map((r) => r.round)).toEqual([1, 2]);
    expect(c.got[1].seed).toBe(b.got[1].seed);
    expect(c.got[1].players.map((p) => p.id)).toEqual(['b', 'c']);
    expect(c.got[1].opts).toEqual({ mode: 'scatter' });
    expect([b.got[1].isHost, c.got[1].isHost]).toEqual([true, false]);
  });
});
