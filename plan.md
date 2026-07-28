# Game Plan: Teeter

## Overview
- **Name:** Teeter
- **Repo name:** teeter
- **Tagline:** Tilt your phone to roll a marble through the maze — race a friend on the very same board.
- **Genre (directory category):** arcade

## Core Loop
A marble sits in a top-down maze. You **tilt the phone** and gravity drags the marble that
way; you steer it along corridors, around walls, past pits, to the exit. Roll too hard into a
turn and you overshoot; ease off and you drift to a stop. Some boards are studded with **holes**
(a fall costs you time) or scattered **gems** you must gather before the exit opens. Score is
**time** — lower is better — so the tension is the constant micro-decision between *charging the
straight* and *feathering the corner*. Win a race by finishing first; beat yourself by shaving
your best time. Every maze is a pure function of its seed, so a friend on a shared link rolls the
**identical board** and you compare head-to-head.

- **Win:** reach the exit (having collected all gems, in the gem mode).
- **Lose / end:** a per-round time limit (DNF if you don't finish); in a race, others may finish first.
- **Moment-to-moment tension:** momentum vs. control — the marble keeps rolling, walls bump you, a hole ends a good run.

## Controls
- **Primary input:** **gyroscope** (`DeviceOrientationEvent`) — you physically tilt the device and
  the marble rolls downhill. **Why this input and not touch:** rolling a ball is *the* canonical
  thing a tilt sensor does; the phone becomes the tray and the marble obeys gravity, which no tap
  can reproduce — a "drag where to go" would put your thumb over the very ball you're steering
  (principle #19's banned reach-across). This is the fleet's **first tilt game**, and the last
  sensor build (uproar, mic) was 5 builds ago, so a sensor is overdue (principle #23).
- **Desktop:** Arrow keys / WASD apply tilt in the held direction (a "virtual tray"); Space = recenter, P = pause, R = restart.
- **Mobile:** gyroscope when available; otherwise the engine's **floating analog joystick**
  (`@ben-gy/game-engine/joystick`) — its vector IS the gravity direction, spawned under the thumb,
  in the lower thumb zone, never over the marble. No D-pad (the ball moves in an analog direction,
  not 4/8 steps — principle #19 says joystick, not pad).
- **Sensor specifics (principle #23):**
  - **Fallback (built first, a real game):** the floating joystick (touch) / arrow keys (desktop),
    feeding the *same* physics integrator as the gyro. A phone with a denied/absent sensor plays the
    full game with a thumbstick, announced honestly ("No tilt sensor — drag to steer"), never a wall.
  - **Permission:** on iOS 13+ `DeviceOrientationEvent.requestPermission()` is called **from the
    Play button's tap handler**; `granted` → gyro, `denied`/absent → joystick fallback. Android/desktop
    have no such function and the event just works (or keys are used).
  - **Pure derivation function (unit-tested hard):** `tiltFromOrientation({beta,gamma,orientation},
    neutral) → {x,y}` in [-1,1]² — applies the round's neutral calibration, screen-orientation
    mapping, a small dead-zone, and clamps. Tested for calibration, dead-zone, clamp, and each
    orientation. The physics step `stepBall(state, tilt, dt)` is the other pure, deterministic unit.
  - **Browser test hook:** a global `__teeterFeed(seq)` injects a scripted tilt sequence so the
    gyro→physics→win wiring is proven end-to-end in a browser with no real sensor.
  - **Disclosed at the permission prompt:** "Teeter reads your phone's tilt (motion) sensor to roll
    the marble. Nothing is recorded, stored, or sent anywhere." Gyro exposes only orientation
    angles — no stream, no camera/mic, nothing to stop at teardown.

## Multiplayer
- **Mode:** live P2P (2–6) **plus** a fully-complete solo-first surface (endless best-time, a UTC
  daily maze everyone shares, async seed-share).
- **Shape:** **versus** — a **parallel same-seed race** (the proven beeline/landbridge/outsize/ballast
  shape). Why versus and not co-op: a maze race against the identical board is the obvious, honest
  competition (whose line was faster), it has *no shared state to desync* and *no seat/board fairness
  problem* (everyone gets the byte-identical maze), and it degrades perfectly — a dropped peer just
  isn't on the results board. Co-op (one shared marble) would be a control-fight, not a game.
- **Topology:** each peer sims **only its own marble** on a maze that is a pure function of
  `(mode, seed)`. **No ball state ever crosses the wire** — only a tiny status gossip. Host transfer
  is therefore a **pure display concern** (onHostChange wired regardless; the promoted peer keeps
  relaying gossip and every peer can still finish and see results).
- **Channels (≤12 bytes):** `st` — status `{k:gemsCollected, f:finished, ms:finishTime, dnf}`.
- **Room entry — all three ways in:** create a room / type the code / scan the QR (stock lobby gives
  all three; QR also verified present, dark-on-light, encoding the invite link).
- **Late joiner:** `RoundInfo.seated` false → spectator ("round in progress — you're in the next one"),
  seated next round.
- **Host leaves:** net.ts re-elects; because no peer depends on the host for its own sim, the survivor
  keeps rolling and reaches its own results — nothing to take over beyond display.
- **End of round → rematch (MANDATORY):** uses `@ben-gy/game-engine/rematch` (`createRounds`). "Play
  again" is a vote + a new round number + a fresh seed; **it never touches the room** (the Net + mesh
  stay up). Waiting state: a visible quorum countdown (`startsInMs`) + host force-start; a decliner /
  closed tab does not deadlock (round starts without them). If the **host** leaves on results, the
  promoted peer runs the rematch inheriting a running **match tally** (wins per player persists across
  rounds). "Back to lobby" (keeps room) and "Menu" both offered. Results show **every** player's time
  and the **optimal (bot) time / route** — "what everyone missed" (principle #9).

## Juice Plan
- **Sound (`/sound`):** gem pickup (bright ping, rising with combo), hole splash (thud), wall bump
  (soft tick, only above an impact-speed threshold), exit fanfare, countdown beats + Go, a subtle
  roll rumble scaled by speed. Mute toggle persisted.
- **Particles/shake:** sparkle burst + score pop on gem; splash + brief screen shake on a fall;
  confetti burst + zoom on the exit; a fading motion **trail** behind the marble.
- **Tweens:** eased camera framing, gem sparkle, exit ring pulse, respawn ghost.
- **Palette:** colour-blind-safe, high-contrast (see Style). `prefers-reduced-motion` → no shake,
  reduced particles, static trail.

## Style Direction
**Vibe:** clean-minimal arcade — a warm "wooden tray" board with crisp ink walls and a bright marble.
**Palette:** deep slate floor, ink-dark walls, a warm amber marble, teal gems, a magenta exit ring,
red-rimmed holes — every mark ≥3:1 on the floor AND distinguished by shape/icon, not colour alone.
**Theme:** dark (arcade/action).
**Reference feel:** the tactile satisfaction of a physical labyrinth ball-maze; the crisp motion of a good marble roller.

## Technical Architecture
- **Stack:** Vanilla TypeScript + Vite.
- **Render:** Canvas 2D (continuous motion, particles, trail, shake).
- **Engine modules used (imported, never copied):** `net`, `rematch`, `turn`, `lobby`, `qr`,
  `rng`, `loop`, `joystick`, `sound`, `storage`, `mobile` + `mobile.css`, `identity`, `feedback`(hosted).
- **Physics:** hand-rolled deterministic circle-in-grid integrator — fixed 120Hz substeps, speed
  capped below wall thickness so no tunneling, no `Math.random` in the sim (determinism for the sim
  bot + fairness). Ball state never synced; only the maze (from seed) is shared.
- **Persistence:** localStorage — settings (mute, reduced-motion override, input pref), best times per
  mode, "seen help", daily-done marker.

## Modes (3, real spread — principle #14; the RULE SET is the axis, not a number)
- **Dash** — small braided maze (~9×9), **no holes, no gems**. Pure racing line; forgiving and fast.
  Time limit 60s. The decision is *how hard to charge*.
- **Sinkhole** — medium maze (~13×13) **with holes, no gems**. Reach the exit; a fall **respawns you
  at the start** with the clock still running (a big cost). Careful, tense control. Limit 90s.
- **Scatter** — large maze (~15×15), **collect all 5 gems** (any order) then exit; holes respawn you
  at start. Routing + control + endurance. Limit 150s.
The host's mode travels **frozen** in the round start (`roundOpts`); guests render `state().hostOpts`;
`modeOf()` validates an id off the wire. Maze size changes how it plays and is measured before ship.

## Non-Goals
- No multi-ball / physics between balls (single deterministic marble).
- No cross-peer physics sync (a race needs only the shared maze).
- No level editor, no accounts, no persistence server.

## How To Play (player-facing copy)
**Tilt your phone to roll the marble to the glowing exit.** In Sinkhole, dodge the dark pits — a fall
sends you back to the start. In Scatter, grab all the gems first. Fastest time wins. No sensor? Drag
to steer (or use the arrow keys). Play a friend on the same maze with "Play with friends".
