// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Ben Richardson
// Shared sim harness for the balance + mechanism tests. Runs a controller against the
// real deterministic physics, optionally recording a per-substep ball trace and the
// event stream so the mechanism audit can re-derive the rules INDEPENDENTLY.

import { createGame, drainEvents, substep, SUB_DT, type GameEvent, type GameState } from '../../src/game';
import { SmartBot, BlindBot, type Controller } from '../../src/bot';
import type { Mode } from '../../src/modes';

export interface RunResult {
  won: boolean;
  over: boolean;
  ms: number;
  falls: number;
  gemsLeft: number;
  substeps: number;
  /** Per-substep ball position (only when record=true). */
  trace: Array<{ x: number; y: number }>;
  /** Events tagged with the substep they fired on (only when record=true). */
  events: Array<{ sub: number; e: GameEvent }>;
}

export interface RunOpts {
  blind?: boolean;
  /** Recompute the steering every N substeps (default 4 = 30 Hz). */
  planEvery?: number;
  /** Record the ball trace + events for the audit (slower). */
  record?: boolean;
  /** Override the controller entirely. */
  controller?: Controller;
}

export function runBot(mode: Mode, seed: number, opts: RunOpts = {}): { state: GameState; result: RunResult } {
  const s = createGame(mode, seed);
  const ctrl = opts.controller ?? (opts.blind ? new BlindBot(seed) : new SmartBot(s.maze));
  const planEvery = opts.planEvery ?? 4;
  const maxSub = Math.ceil(mode.limitMs / 1000 / SUB_DT) + 20;
  const trace: RunResult['trace'] = [];
  const events: RunResult['events'] = [];
  let tilt = { x: 0, y: 0 };
  let i = 0;
  for (; i < maxSub && !s.over; i++) {
    if (i % planEvery === 0) tilt = ctrl.tilt(s);
    substep(s, tilt);
    if (opts.record) {
      trace.push({ x: s.ball.x, y: s.ball.y });
      for (const e of drainEvents(s)) events.push({ sub: i, e });
    } else {
      s.events.length = 0;
    }
  }
  return {
    state: s,
    result: {
      won: s.finished,
      over: s.over,
      ms: s.elapsedMs,
      falls: s.falls,
      gemsLeft: s.gemsLeft,
      substeps: i,
      trace,
      events,
    },
  };
}

/** Median of a numeric array (integer-ish). */
export function median(xs: number[]): number {
  if (xs.length === 0) return NaN;
  const a = [...xs].sort((p, q) => p - q);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
