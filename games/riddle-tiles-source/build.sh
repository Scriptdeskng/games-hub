#!/bin/sh
# Build: bundles src/ into dist/game.js and copies the static files.
# Needs esbuild:  npm i esbuild
# UI art: assets/kit (word-game UI kit). Layout and popups: src/ui.js + src/main.js.
set -e
rm -rf dist && mkdir -p dist
npx esbuild src/main.js --bundle --minify --format=iife --target=es2019 --loader:.json=json --outfile=dist/game.js
cp index.html style.css portal.js dist/
cp -r assets dist/ 2>/dev/null; true

echo "built dist/"
