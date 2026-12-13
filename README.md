# best-tactics-game-entry

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/GBNK619/best-tactics-game-entry/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/GBNK619/best-tactics-game-entry/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

# Saltcinder Tactics — 5 heroes, 4 missions, 9 foe types, cover and high ground on every grid

A complete turn-based tactics campaign in vanilla HTML/CSS/JS. Command five
heroes against the cinder host across four hand-built 11×7 battlefields:
rout a shore party, seize and hold a beacon, survive three waves, then kill
Captain Vey and his guard. No build step, no assets, no network — open it and
play, online or from `file://`.

## Features

- **5 distinct heroes** — Mara the Blade (cleave splash), Ilya the Archer
  (range 2–3), Sable the Cinder Mage (plus-shaped AoE nova), Ana the Field
  Medic (heals at range 2), Fen the Scout (move 6, free Dash for +1 AP).
- **9 foe types** — Husk, Spitter, Brute, Wraith, Lancer, Hexer, Bulwark,
  Stinger, and Captain Vey the boss, each with its own stats, glyph and colour.
- **4 missions, 4 objectives** — rout, seize-and-hold the beacon for two
  end-of-turn charges, survive 3 waves with reinforcements, boss + guards.
  Between missions the squad rests (+40% HP) and you pick 1 of 3 upgrades.
- **Terrain that matters on every grid** — ashwood and ruins give cover
  (−2 damage taken, move cost 2), high ground grants +1 range and +2 ranged
  damage, brine pools are impassable, ember vents burn for 2 HP at turn end.
  A legend is always on screen.
- **2 action points per hero**, move and attack/heal in any order. Movement
  range is computed with terrain-cost BFS and highlighted tile by tile;
  attackable foes get rust brackets.
- **Damage forecast before you commit** — damage, hit %, cover and high-ground
  modifiers, counterattack warning, multi-target totals for the mage nova.
  Confirm, or Esc to cancel.
- **Enemy AI turns** — foes pathfind toward targets, prefer wounded heroes
  and your Medic, ranged foes keep their distance and seek cover/high ground.
  The foe phase animates step by step with a combat log.
- **Seeded, deterministic rolls** — the seed is shown in the HUD;
  `?seed=N` changes every hit roll. Counterattacks, floating damage numbers,
  WebAudio synth sounds (M to mute), campaign grade (S/A/B/C) and full stats.

## How to play

| Input | Action |
|---|---|
| Click teal tile | Move selected hero there (1 AP) |
| Click rust-bracketed foe | Aim — read the forecast, then Confirm / Enter / click again |
| Click wounded ally (Ana selected) | Aim a heal, then confirm |
| Click tile (Sable selected) | Aim the Cinder Nova splash |
| Arrows / WASD | Move the yellow cursor |
| Enter / Space | Act on the cursor tile / confirm |
| Tab, 1–5 | Cycle / pick a hero |
| E | End turn |
| Esc | Cancel aim |
| H / M / R | Help overlay / mute / restart mission |

## How to run

Open `game/index.html` in any modern browser — double-clicking the file
works, no server needed. To hand the entry in, run `node main.ts` from the
repo root (see the header comment in `main.ts`).

## Screenshot poses

Deterministic composed frames for judging, each holding its exact state:

- `game/index.html?shot=start&seed=7` — cover: mission 2 mid-battle, Archer
  on high ground aiming at a Lancer, Scout holding the beacon, forecast live.
- `game/index.html?shot=play&seed=7` — Cinder Mage nova aimed into four foes.
- `game/index.html?shot=return&seed=7` — mission complete, three upgrades.
- `game/index.html?shot=end&seed=7` — campaign victory, grade and stats.

## Tech

Vanilla HTML/CSS/JS, classic scripts (no modules, so `file://` works),
canvas board with code-drawn terrain and unit tokens, DOM HUD and panels,
fixed 1280×800 stage that scales to the window, WebAudio oscillator synth,
mulberry32 seeded RNG. Zero external assets; fully offline.

<sub>Entered on [make.fun](https://make.fun/?ref=7f0qee22&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
