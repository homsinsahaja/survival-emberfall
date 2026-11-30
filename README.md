# Emberfall Vale

[![Competition](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![Rank](https://make.fun/badge/best-survival-game-20261130-2200/homsinsahaja/survival-emberfall/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![Reward](https://make.fun/badge/best-survival-game-20261130-2200/homsinsahaja/survival-emberfall/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

An original 2D survival game that plays offline in a desktop browser from
static files. You are the warden of Emberfall Vale: gather wood, stone and
wildberries by day, raise a campfire before dark — its light is the only
thing the wolves fear — and survive until the dawn of Day 4.

## How to play

Serve `game/` with any static server and open `game/index.html`, or run
`node serve.ts` if present — no build step, no network requests, no files
fetched at run time. All art is drawn on canvas and all sound is synthesized
with WebAudio.

| Key | Action |
| --- | --- |
| WASD / Arrows | Move |
| E (or click near a resource) | Gather wood, stone or berries |
| Q | Eat berries (restores hunger and a little health) |
| 1, then click / B | Place a campfire (5 wood, 3 stone) — wolves will not enter its light |
| 2, then click / B | Place a palisade (4 wood) — blocks wolves until chewed through |
| F | Shout — scares nearby wolves off |
| M | Mute |
| Enter | Start |
| R | Play again after the end |

## The rules

- **Day and night:** each day lasts 120 seconds — 75 of daylight, 45 of
  night. Wolves spawn at nightfall and melt away at dawn. A storm may roll
  over the vale by day and slow you down.
- **Health and hunger:** hunger drains steadily; eat berries to restore it.
  Starving drains health, while a well-fed warden slowly recovers.
- **Gather and build:** trees give wood, berry bushes give berries, rocks
  give stone. New growth sprouts each dawn. A campfire's ward keeps wolves
  at bay; a palisade holds them back until it is torn down.
- **Win:** survive until the dawn of Day 4. **Lose:** your health reaches
  zero — to a wolf's bite or to starvation.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  the output directory and writes `dossier.json` with the vendored make.fun
  library. Run it with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.
- `game/index.html` — the page; `game/src/` holds the game, one file per
  job: `config.js` (tuning), `random.js` (seeded RNG), `audio.js`
  (synthesized sounds), `world.js` (rules and simulation), `render.js`
  (canvas drawing and HUD), `input.js` (keyboard and mouse),
  `autopilot.js` (the screenshot-scene player), `main.js` (frame loop and
  screens).
- `screenshots/` — four real renders of the game: the title, a day of
  gathering, a night by the campfire with wolves near, and the victory.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `LICENSE` — MIT.

## Screenshots

The scenes are staged deterministically from the game's own rules with
`?shot=title|day|night|win&seed=1` — the same code a player drives, played
forward by the autopilot in `game/src/autopilot.js`.
