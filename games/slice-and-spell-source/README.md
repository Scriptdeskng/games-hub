# Slice & Spell (Vuma Games)

Word-linking game in a pizzeria. HTML5, no engine, no ads.

- **Play:** swipe across the letters on the pizza. Crossword words fill the grid (5 points per letter); other real
  words are bonus words (free; every 5 earn 10 coins). Shuffle is free; a hint (chef's hat) reveals a letter for 25 coins.
- **Moves (Vuma lives):** crossword words and wrong/repeated words each use a move. Moves = words + spare
  (level 1 unlimited, then 4 → 3 → 2 spare). Run out with words left (or leave mid-level) and you lose a life.
  3 free lives a day; locked until midnight when they're gone. Buy a life: 50 coins, −20 leaderboard points, +3 moves.
  Bought lives carry over. Shared logic: `src/vuma-lives.js`.
- **Levels:** 400 generated (`src/levels.json`, made by `tools/gen_levels.py`): 3–4 letters early, 7 letters with
  8 words by level 300. After 400 the game loops through levels 121–400 with shuffled letters (endless).
  Required words come from SCOWL's common tiers; bonus words from a 42k-word dictionary; profanity filtered.
- **Art:** the pizzeria word-game kit (`assets/kit/`). Kit's own "Word Pizza" brand painted out of the town sign.
  Blue pill + bonus icon recoloured to tomato red; kitchen background softened. No chef character.
- **Logo:** "11 Bedtime" PSD template rebuilt as SLICE & SPELL (`tools/logo3.py`, Lilita One).
- **Motion:** Tweenline (`src/juice.js`, `src/ui.js`). **Sound:** only MP3s from our sound/music packs
  (`src/audio_manifest.json`); nothing is synthesised.
- **Portal hooks:** `portal.js`.

Build: `npm i esbuild && sh build.sh` → upload `dist/` to Vercel (static).

## Build

```sh
npm install      # once: installs esbuild
npm run build    # writes dist/ - the folder Vuma deploys
```
