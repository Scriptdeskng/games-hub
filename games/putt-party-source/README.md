# Putt Party: 3D mini-golf for Vuma Games

One hole at a time, with slingshot controls (from the Golf Battle study):

- **Grab and pull:** put your finger on the ball and pull back, away from where you want it to go. Let go to putt.
- **Power:** power is (pull length ÷ max pull)². Full power is 360/750 of the screen width (80% on 4:3 tablets), and a pull of 6% or less is cancelled.
- **Meter:** turns green, yellow, orange and red at 52%, 79% and 94%.
- **Guideline:** the dotted line shows the path, including one bounce off a rail.
- **Turning the view:** drag anywhere off the ball. Hold VIEW to see the whole hole.

The first hole of course 1 has a tutorial in which an animated glove (`assets/ui/glove.svg`) demonstrates the pull. Each hole allows 3–5 strokes, and fewer strokes earn more points:

- Hole-in-one: 500
- 2 strokes: 300
- 3 strokes: 200
- 4 strokes: 130
- 5 strokes: 80
- 6 or more strokes: 50

Each hole has three bonuses worth +50 each:

- **On the green**: reaching the cup area within par − 1 strokes.
- **No sand or water**.
- **Under the time limit**.

If you run out of strokes, you lose a life (Vuma rules) and get a consolation score based on how close the ball finished. You can also buy a life for 60 coins and 150 points, which gives +2 strokes on that hole.

A level is a course of 3–4 holes, and you pass it by reaching the course's target score. Courses 1–12 are hand-made; after that, courses are remixed from the harder holes.

## Build
    npm i
    sh build.sh        # -> dist/ (static: index.html, game.js, style.css, portal.js, assets/)

## Files
- `src/main.js`: game flow, scoring, lives, HUD, popups.
- `src/hole.js`: hole model and ball physics. Every track tile's collision shapes are defined here, in tile space.
- `src/courses.js`: holes (drawn as small grids of tile letters) and courses.
- `src/world.js`: three.js scene. Loads the tile models, places props, and handles the camera, putter and effects.
- `src/ui.js`, `style.css`: UI from the Golf UI kit, plus KUI icons.
- `src/juice.js`: Tweenline helpers.
- `src/audio.js` + `audio_manifest.json`: sounds from our packs.
- `src/vuma-score.js`: Vuma score-event contract.
- `src/vuma-lives.js`: Vuma lives rules.
- `portal.js`: optional portal hooks.
- `tools/logo.py`: rebuilds the logo from the "07 Final Episode" PSD logo template.
- `tools/audio.py`: picks the pack sounds and converts them to MP3.

## Assets
- `assets/models/`: Grab3D mini-golf models, CC0 (see LICENSE.txt). Textures are resized to 512 px WebP and meshes are meshopt-compressed.
- `assets/ui/kit/`: Golf UI kit (licensed by Kilimanjaro).
- `assets/ui/icon_*`, `toggle_*`: KUI.
- `assets/ui/logo.webp`: Putt Party logo.
- `assets/audio/`: UI SFX Mega Pack, BaykalArts HyperCasual Voice & SFX, Mad Broklis Hyper Casual Sounds.
