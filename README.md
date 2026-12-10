[![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/samidyt/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890-makefun/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/samidyt/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890-makefun/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

# When the Mountain Calls — an ASCII Roguelike

An original desktop browser ASCII roguelike, built for the [make.fun bounty](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890). One adventurer (`@`) crosses a seeded mountain pass of nine connected regions, one keyboard turn at a time.

## The game

- **Seeded pass, nine regions.** Every seed builds a different mountain — rooms, corridors, traps, shrines and dens — and the seed is shown on screen, so any run can be replayed exactly (`?seed=N`).
- **One quest per seed.** Recover the Sunken Relic, break the curse at the Old Shrine, or drive out the Mountain Beast. A true clue names the region and the gear the quest needs, and it stays on screen the whole run.
- **Gear gates danger.** A Rope crosses the river, a Warm Cloak stops the bitter cold of Regions 8–9, a Torch lights the dark, an Iron Blade is the only edge that wounds the Beast, a Ward Charm stills the curse. Gear is found in chests in fixed regions, so the pass can be learned.
- **Ordinary encounters are tactical.** Wolves, rock trolls and cave imps are fought bump-to-bump, but every fight is a choice: stance (Bold / Guard / Normal), luring enemies onto spike traps, waiting to catch your breath, spending a ration or a salve — or stepping back and letting them come to you.
- **The pass changes when you turn back.** Finishing the quest drops rockfalls on the old trail, opens a shortcut, and fresh wolves den in the dark. You still have to walk home to the Pine Gate.
- **Death ends the run.** The end screen reports the seed, the quest, regions reached, turns, kills and gear carried. Press R for a new mountain.

## How to play

Open `game/index.html` in a desktop browser (or `node serve.ts` and open http://localhost:8080). No network, no build step.

- **Arrows / WASD / YUBN** — move (one key, one turn; bump an enemy to attack)
- **1 / 2 / 3** — stance: Bold (+damage, +taken) / Guard (half damage both ways) / Normal
- **Z** — wait and catch your breath (+1 HP)
- **Q** — eat a ration (+5 HP) · **E** — drink a salve (+8 HP)
- **P** — pause · **Enter** — start · **R** — a new mountain after the run ends
- **`[ ]`** on the title screen — change the seed

## Layout

- `game/` — the game as static files: `index.html` plus `src/` (`config.js` tuning and names, `random.js` seeded RNG, `world.js` map, quests, combat and turns, `render.js` the ASCII painter and panels, `input.js` keyboard, `shots.js` staged screenshot scenes, `main.js` boot and loop)
- `main.ts` — the entry program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the vendored make.fun library
- `screenshots/` — four real renders of the game's own code: the cover (title and quest), an ordinary encounter with its choice, the changed pass on the way back, and a run's end
- `vendor/makefun-game.ts` — make.fun's game library, vendored unchanged
- `serve.ts` — a tiny static server for local play

## Credits

All ASCII art is drawn in code for this entry — no external assets are used, and no asset pack was needed. Original work, not a fork or port of any existing roguelike. Built with the make.fun kit's `makefun-game.ts` library (vendored under `vendor/`).
