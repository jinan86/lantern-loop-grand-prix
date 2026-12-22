# Lantern Loop Grand Prix

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/jinan86/lantern-loop-grand-prix/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/jinan86/lantern-loop-grand-prix/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

An original kart racer set at a night-market festival: eight karts on a
lantern-lit grid, three laps, drift-boosts that pay out in blue and gold
sparks, item crates with a position-weighted roulette (lantern boosts, a
bubble shield, ink blots, homing starfruit rockets), paper stars along
the racing line, boost pads, and a dirt shortcut behind the stalls for
drivers who go looking. Two circuits — Lantern Loop and Harbor Hairpin —
and three difficulties, from Sunday Stroll to the Midnight Final.

## Play

Open `game/index.html` in a desktop browser (or `node serve.ts`, then
http://localhost:8080). No network, no build step, no assets to load:
the world is canvas-drawn and every sound is WebAudio.

- **Drive:** `W A S D` or arrow keys; holding the mouse button steers
  toward the pointer and accelerates.
- **Drift:** hold `Shift` (or `Space`) while steering through a corner;
  release when the sparks turn gold for the big boost.
- **Item:** `E`, `Enter`, or click — the roulette lands better items the
  further back you are, so no race is settled until the line.
- **Also:** `P`/`Esc` pause, `R` restart, `M` mute.

You start eighth. The lap counter, position, live standings, minimap
(with the shortcut dashed in gold) and race-progress ribbon keep the
whole field in view while you hunt the finish down.

## Layout

- `game/index.html` — the page: one canvas, one status line
- `game/style.css` — full-window canvas, nothing else to load
- `game/src/config.js` — circuits, racers, items, kart feel, difficulties
- `game/src/track.js` — spline geometry, progress, scenery scatter
- `game/src/physics.js` — kart movement, drift charge, spins, collisions
- `game/src/ai.js` — rival racing lines, corner braking, item intent
- `game/src/items.js` — crates, the roulette, rockets and ink
- `game/src/render.js` — the world: road, kerbs, stalls, karts, effects
- `game/src/hud.js` — title, countdown, lap counter, standings, results
- `game/src/input.js` — keyboard and mouse, folded into one state
- `game/src/audio.js` — synthesised engine, drift hiss and fanfare
- `game/src/main.js` — race director: state machine, camera, particles
- `main.ts` — the competition hand-in: copies `game/` and
  `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `screenshots/` — four real renders: mid-race drift, the grid, an item
  crate with a rocket away, and crossing the finish first
  (`?shot=race|grid|item|finish` reaches each state; `?auto=1` lets a
  rival brain drive your kart for a hands-free play-test)

MIT licensed.
