# Park Out — HTML5 (Three.js)

Build:  npm i three esbuild   then   sh build.sh   -> dist/
Run locally: serve dist/ with any static server (e.g. `npx serve dist`) — opening index.html from disk won't load the models.

- src/level.js   gameplay (cars, swipe, collisions, exiting)
- src/main.js    game flow, camera, input
- src/env.js     parking lot, roads, buildings
- assets/levels.json  151 levels converted from the template
- portal.js      optional portal hooks (no ads) for Vuma etc.

## Build

```sh
npm install      # once: installs esbuild and three.js
npm run build    # writes dist/ - the folder Vuma deploys
```
