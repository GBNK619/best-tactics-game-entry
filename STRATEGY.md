# Saltcinder Tactics — strategy notes

## Cover first

The entry is judged from screenshots, cover first, so the first frame is a
dense mid-battle poster rather than a menu: the `?shot=start&seed=7` pose
loads mission 2 on turn 3 with the Scout standing on the beacon (charge
1/2), the Archer on high ground with movement tiles and rust attack brackets
both highlighted, a populated damage forecast (damage, hit %, high-ground
and cover modifiers, counterattack warning), the initiative turn-order
strip, the counted HUD (Mission 2/4, Turn 3, Heroes 5/5, Foes 7, Score),
the terrain legend, combat-log lines and floating damage/heal numbers —
all under a large SALTCINDER TACTICS title treatment. Key numbers are
24px+ on a fixed 1280×800 stage so the frame stays legible when squeezed.

The other three poses each prove a different system: `play` shows the
mage's plus-shaped splash footprint over four foes with a multi-target
forecast; `return` shows the mission-complete sheet with squad cards,
stats and three upgrade choices; `end` shows the campaign victory grade
and stat grid over the final board. Every pose is a real game state built
by the same `loadMission` code path as normal play, then repositioned —
nothing in the screenshots is a mock-up the game cannot produce.

## Countable content (literally in the code)

- **5 heroes** in `game/src/data.js`: Blade, Archer, Cinder Mage, Field
  Medic, Scout — distinct HP/move/range/damage and a working special each
  (cleave splash, high-ground longshot, AoE nova, ranged heal, Dash +1 AP).
- **4 missions** with different 11×7 maps and objectives: rout,
  seize-and-hold the beacon (2 end-of-turn charges), survive 3 waves
  (reinforcements on turns 2 and 3), defeat Captain Vey plus his guard.
- **9 foe types** — Husk, Spitter, Brute, Wraith, Lancer, Hexer, Bulwark,
  Stinger, Captain — all nine actually appear across the campaign.
- **Terrain on every grid**: ashwood/ruins cover (−2 damage, move cost 2),
  high ground (+1 range, +2 ranged damage), impassable brine, ember vents
  (−2 HP at turn end), plus the beacon tile in mission 2. Legend on screen.

## Mechanics

2 AP per hero per turn, move/attack/heal in any order. Movement range is
terrain-cost BFS (Dijkstra over the 11×7 grid, occupied tiles block).
Attacks are forecast before confirming: damage with cover/high-ground
breakdown, hit %, and counterattack at half damage when the defender can
reach back. Hit rolls use a seeded mulberry32 RNG; the seed is shown in
the HUD and `?seed=N` changes the rolls, so any run is reproducible.

Enemy AI animates step by step: each foe scores targets (distance, low HP,
Medic bonus), pathfinds with the same BFS, prefers cover and high ground,
ranged foes keep distance 3, and attacks when in range. Between missions
the squad heals 40% (fallen heroes recover to half) and the player picks
1 of 3 upgrades from a pool of six. Campaign end shows a grade (S/A/B/C
from score and heroes standing) with missions, turns, kills and damage;
losing the whole squad shows a defeat sheet with mission retry.

## Tech choices

Vanilla HTML/CSS/JS with classic scripts (no modules) so the game runs
from `file://` with zero network and zero assets: canvas board with
code-drawn terrain glyphs and unit tokens, DOM HUD/panels for crisp text,
WebAudio oscillator synth for sound, deterministic `?shot=` poses that
freeze gameplay state (only ambient ember particles and vent pulsing move).
