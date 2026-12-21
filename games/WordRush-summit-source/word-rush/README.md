# Word Rush (Summit project, for Vuma Games)

Open this folder in Summit 0.3.5 or newer (File → Open). It uses Summit Feel for its effects. It is a 4 × 4 letter game in the style of Ruzzle: you slide across touching letters to make words, and you must reach the target score before the 90 seconds run out.

## Where things are
- `scenes/`: menu, game, and the popups win, lose, nolives, settings and howto. Change the layout in the editor.
- `scripts/main.js`: how the game plays (input, timer, results, shuffle and hint, Vuma lives). The prices are at the top.
- `scripts/words.js`: the rules: letter points, bonus tiles, scoring, board making, level targets, stars and coins.
- `styles.css`: tiles, badges, bars, text outlines and the connector line.
- `assets/ui/connector.png`, `connector-ok.png` and `connector-bad.png`: the line between selected tiles. It is drawn one capsule per step, the way Ruzzle does it, as a 9-slice so the round ends keep their shape. Replace these images to restyle it, and set the thickness with `LINE_W` in main.js.
- Effects: Project Settings → Feel. The game plays them by name: buttonPress, roundStart, tilePick, tileFound, tileWrong, hintTile, wordFound, bigWord, wrongWord, repeatWord, starEarned, winStar, clockTick, timeUp, noCoins, spend and coinsIn. Change the effects there; no code changes are needed.
- `assets/kit/`: the PNG UI kit. `assets/ui/logo.png` is the logo. `assets/audio/` holds sounds from the Mad Broklis hyper-casual pack.
- `assets/data/words.txt`: the dictionary. It has 73,812 words; words marked `+` are common words, which are used for boards, hints and "you missed". It comes from SCOWL; see `WORDLIST_COPYRIGHT.txt`.
- `tools/make_logo.py`: rebuilds the logo in the Puzzle Pieces PSD style. Example: `python3 tools/make_logo.py --top WORD --bottom RUSH --out assets/ui/logo.png`.
- `tools/test-words.mjs`: tests for the rules (`node tools/test-words.mjs`).

## Rules in short
- Every level lasts 90 s. The target is 60 at level 1 and rises each level, up to a cap of 420.
- Stars are given at 1×, 1.5× and 2× the target.
- Letter scores use Scrabble values. 2L and 3L multiply one letter; 2W and 3W multiply the whole word. Words of 5 or more letters get a bonus of +5 for each letter past 4.
- Coins: you start with 100. A cleared level pays 10 + 5 per star, plus 5 for a word of 6 or more letters. A shuffle costs 20 and a hint costs 30.

## Vuma
- Lives: 3 free lives a day. Missing the target costs a life.
- "+30 seconds" buys a life (60 coins and −100 points) and spends it at once.
- When you are out of lives, a popup shows a countdown and a "buy a life" button.
- Each cleared level sends `levelComplete({level, points, total})`. A bought life sends `penalty(100)`.
- Costs are in Project Settings → Portals → Vuma.

## Dev console (Play builds)
- `coins 500`: add coins.
- `level 12`: jump to a level.
- `time 5`: set the clock.
- `words`: list the words on the board.
- `lives`: refill lives.
