#!/bin/sh
set -eu
npm run build
# V12 and V13 are served as native ESM. Check the modules without bundling the Stellar SDK.
for module in desk guide v12 v13 nova; do
 node --check "site/$module.js"
done
for name in ten lab archive; do
 ./node_modules/.bin/esbuild "$name-ui.js" --target=es2022 --bundle --format=esm --minify --outfile="site/$name-app.js"
done
./node_modules/.bin/esbuild nova/reconcile-browser.mjs --platform=browser --bundle --minify --format=esm --target=es2022 --outfile=site/reconcile-rpc.js
