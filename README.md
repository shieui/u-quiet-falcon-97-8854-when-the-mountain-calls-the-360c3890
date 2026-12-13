# When the Mountain Calls — The ASCII Roguelike

[![make.fun bounty](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/shieui/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/shieui/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original desktop-browser roguelike drawn in ASCII. One `@` adventurer crosses a
seeded mountain pass of **nine connected regions** (numbered 1–9 on the map) on
keyboard turns. Each seed sets exactly one quest — recover the Sun Relic, break the
Pass Curse, or drive out the Old Beast — and one **true clue** that names where the
quest and the key gear really are.

- **Gear gates danger:** Rope makes scree `%` safe, Lantern the dark `:`, Crampons
  ice `~` (and slipping past foes), the Iron Bell calms foes and weakens the Beast.
  Without the gear you may still try — at a cost in HP.
- **Ordinary encounters are a real choice:** foes telegraph `LUNGE`, then you pick
  Strike / Brace (+Focus) / Throw Stone (push) / Slip Past / Bell or Herb, with the
  exact damage and cost of each shown before you commit. Ledges `^` add +1 Strike.
- **The return journey changes the pass:** finishing the quest brings a storm —
  snowdrifts `S` bury paths, a fallen pine `=` opens a shortcut, ice melts and
  forms elsewhere. Get back to trailhead `X`; death ends the run, and either way
  the run reports its outcome.

## Play

```sh
node serve.ts        # serves game/ on http://localhost:8080
```

Then open the page. No network, no libraries, no build step. Choose a seed with
`?seed=YOUR-SEED` (default `MOUNTAIN-7`); the same seed always builds the same pass.

Controls: arrows / WASD / HJKL move, `1`–`5` encounter choice, `E` use the curse
shrine, `.` wait, `R` retry seed, `N` new seed.

## Source layout

- `game/src/random.js` — deterministic seeded RNG
- `game/src/world.js` — nine-region pass, quest, true clue, gear gates, storm change
- `game/src/combat.js` — foe intent and the five tactical choices
- `game/src/art.js` — original ASCII art and its credit
- `game/src/render.js` — map + seed/region/quest/clue/gear/encounter panel
- `game/src/main.js` — game state, keyboard turns, screenshot presets
- `main.ts` — hand-in: copies `game/` + `screenshots/` to `/output`, writes `dossier.json`

Art: original ASCII drawn for this game by shieui, credited in-game; no external assets.
MIT licensed.
