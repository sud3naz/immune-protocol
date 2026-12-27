#!/bin/sh
set -eu
npm run build
./node_modules/.bin/esbuild browser.js --target=es2022 --bundle --format=esm --minify --outfile=site/app.js
./node_modules/.bin/esbuild ten-ui.js --target=es2022 --bundle --format=esm --minify --outfile=site/ten-app.js
