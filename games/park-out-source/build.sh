#!/bin/sh
# Builds a ready-to-upload folder in dist/
set -e
cd "$(dirname "$0")"
rm -rf dist && mkdir -p dist
npx esbuild src/main.js --bundle --minify --format=iife --target=es2019 --outfile=dist/game.js
npx esbuild src/solver-worker.js --bundle --minify --format=iife --target=es2019 --outfile=dist/solver-worker.js
cp index.html style.css portal.js dist/
cp -r assets dist/
