#!/bin/sh
set -eu
npm run build
for name in ten lab archive; do
 ./node_modules/.bin/esbuild "$name-ui.js" --target=es2022 --bundle --format=esm --minify --outfile="site/$name-app.js"
done
