#!/bin/sh
# Build: bundles src/ into dist/game.js and copies the static files.
# Needs:  npm i   (esbuild + three)
set -e
rm -rf dist && mkdir -p dist
npx esbuild src/main.js --bundle --minify --format=iife --target=es2019 --loader:.json=json --outfile=dist/game.js
cp index.html style.css portal.js dist/
cp -r assets dist/
echo "built dist/"
