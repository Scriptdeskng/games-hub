# Pair Up! — learning memory game (HTML5, no ads)

Build:  npm i esbuild   then   sh build.sh   -> dist/   (upload dist/ to Vercel or any static host)

- src/themes.js   the 11 learning themes and their cards (add items / themes here)
- src/levels.js   endless level rules: cards per level, time limit, picture/name mode, shuffle twist
- src/main.js     game flow, scoring, timer, power-ups, panels
- src/juice.js    game-feel helpers on Tweenline (src/tweenline.mjs): pops, shakes, panel drops, coin flights, sparkles
- src/audio.js    music + effects from the sound packs (assets/audio, list in src/audio_manifest.json)
- portal.js       optional portal hooks for Vuma etc. (no ads)

Logo: rebuilt from the "Puzzle Pieces" PSD logo template (Lilita One font).
Sound: Hyper Casual Game Sound Effects & Music Loops, Hyper Casual Voice & SFX pack, UI SFX Mega Pack.
Credits: card art — Microsoft Fluent Emoji 3D (MIT). Flags — flag-icons (MIT). Fonts — Fredoka, Nunito (SIL OFL). UI — Find the Pair UI kit.

## Build

```sh
npm install      # once: installs esbuild
npm run build    # writes dist/ - the folder Vuma deploys
```
