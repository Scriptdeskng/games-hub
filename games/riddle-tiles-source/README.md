# Riddle Tiles (Vuma Games)

Riddle + letter-tile word game. HTML5, no engine, no ads.

- **Play:** read the riddle, tap tiles to fill the answer boxes in order, tap a placed tile to take it back.
  A full answer is checked: right → points and the next riddle; wrong → boxes clear and it costs 5 × (wrong tries on this riddle).
- **Hints (cost points):** Letter −10 (reveals one correct letter, locked in), Extras −15 (removes all decoy tiles, once per riddle). Clear is free.
- **Scoring:** 5 per letter, +10 with no hints, +1 per 2 seconds left. The clock only removes the speed bonus; it never ends the riddle.
- **Levels (endless):** 4–6 riddles each. Answers grow from 3–4 letters to 7–10, decoys from 2 to 9, time from ~45 s to ~22 s.
  Pass by reaching the target score (1–3 stars). Tuning: `src/levels.js`. Riddles: `src/riddles.js` (175, add more freely).
- **Vuma lives:** 3 free a day; missing a level's target (or leaving mid-level) costs one. With none left: locked until midnight.
  Buy a life for 50 coins (−20 leaderboard points); from the fail screen it also gives one extra riddle to reach the target.
  Bought lives carry over. Shared logic: `src/vuma-lives.js` (same file as the other Vuma games). Coins come from passed levels.
- **UI:** the word-game UI kit (`assets/kit/`): letter tiles (grey = rack, orange = placed, green = correct/revealed,
  black = wrong), tile mascots on popups, sunburst/plaid backgrounds, CONTINUE / TRY AGAIN buttons, icons. The kit's flat
  buttons and boxes are drawn in CSS with its exact colours (crisp at any size). Layout + popups: `src/ui.js`, `src/main.js`.
  Logo = RIDDLE TILES spelled with the kit's letter tiles. Font: Lilita One.
- **Motion:** Tweenline (`src/juice.js`). **Sound:** only the MP3s from our UI SFX + Hyper Casual packs (`src/audio_manifest.json`); nothing is synthesised.
- **Portal hooks:** `portal.js` (init, gameplayStart/Stop, levelStart, levelComplete, submitScore, livesChanged).

Build: `npm i esbuild && sh build.sh` → upload `dist/` to Vercel (static).

## Build

```sh
npm install      # once: installs esbuild
npm run build    # writes dist/ - the folder Vuma deploys
```
