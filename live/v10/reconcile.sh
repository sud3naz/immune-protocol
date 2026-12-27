#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
umask 077
proof=$(mktemp)
trap 'rm -f "$proof"' EXIT
node v10/audit.mjs >"$proof"
python3 v10/ledger.py post <"$proof"
cat "$proof"
