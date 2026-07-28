# Teeter

**Tilt your phone to roll a marble through the maze — race a friend on the same board.**

🎮 Play: https://teeter.benrichardson.dev

## What it is

Teeter is a tilt-controlled marble maze. You hold your phone flat, tilt it, and a
marble rolls downhill under real momentum — you steer it along corridors, around
walls, past pits, to a glowing exit. The whole game lives in that one verb: the
constant micro-decision between charging a straight and feathering a corner so you
don't overshoot. Your score is your **time**, so it rewards a clean line, not luck.

Every maze is generated from a seed, which means a friend on the same link rolls the
**identical board**. That's the multiplayer: a parallel same-seed race where you each
roll your own marble and compare times — nothing to desync, and the results show
everyone's run and the fastest line.

It's the catalogue's first game built around the **motion sensor** rather than the
touchscreen — but a missing or denied sensor never blocks you: a floating joystick (or
the arrow keys on a computer) plays the full game.

## How to play

- **Tilt** your phone to roll the marble. The further you tilt, the faster it rolls.
- Reach the **glowing exit**. Fastest time wins.
- **Sinkhole** mode: dodge the dark pits — fall in and you roll back to the start.
- **Scatter** mode: collect every gem, then the exit opens.
- **No tilt sensor?** A joystick appears — drag anywhere to steer. On a computer, use
  the arrow keys / WASD. Tap **Recenter** to make "level" wherever you're holding it.

Three modes: **Dash** (a small open sprint), **Sinkhole** (pits that reset you), and
**Scatter** (gem collection across a big maze).

## Multiplayer

Live peer-to-peer for 2–6 players, no server. Tap **Play with friends** to create a
room, then share the link, read out the code, or show the QR. Everyone rolls the same
maze at once; the results screen shows every player's time and the optimal line. It's
a same-seed race, so nothing about the marble crosses the wire — only a tiny status
gossip — and if the host leaves, the game keeps running for everyone else. A public
signaling relay only introduces the two browsers; no game data is stored on a server.

## Privacy

Teeter reads your device's **tilt (motion) sensor** to move the marble. Nothing is
recorded, stored, or sent anywhere — it's just an orientation angle turned into a
direction, in your browser. No accounts, no cookies, no tracking. Anonymous, cookie-less
page-view counts via Cloudflare Web Analytics; multiplayer adds only the P2P relay.

## Tech

- Vite 6 + vanilla TypeScript
- Canvas 2D rendering, a hand-rolled deterministic marble physics integrator
- Shared engine: fixed-timestep loop, floating joystick, procedural audio, Trystero P2P netcode
- Vitest for logic, physics determinism, maze solvability, a balance/solvability sim, a
  mechanism audit, and the full P2P contract
- GitHub Pages hosting

## Local dev

```bash
npm install
npm run dev
npm test
npm run build
npm run preview
```

## License

[GNU Affero General Public License v3.0 or later](./LICENSE), with an attribution
requirement added under section 7(b) — see [ADDITIONAL-TERMS.md](./ADDITIONAL-TERMS.md).

A separate commercial licence without the AGPL's source-disclosure obligations is
available on request: <hi@ben.gy>.

Third-party components keep their own licences — see [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md).
