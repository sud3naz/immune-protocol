#!/bin/sh
# A self-hosted witness. Never copy the private key or the journal to a coordinator.
set -eu
umask 077
cd "$(dirname "$0")/.."
: "${KEY:?Path to this host own witness key}"
: "${PROFILE:?Path to reviewed plan}"
: "${FINGERPRINT:?Mandate digest confirmed independently}"
: "${IMMUNE_HISTORY:?Local history proof}"
: "${IMMUNE_HORIZON:?Secondary HTTPS origin}"
: "${IMMUNE_DIRECTORY:?Approved external directory}"
: "${IMMUNE_TESTNET_RPC:?Independent Testnet RPC URL}"
: "${IMMUNE_MACHINE:?Pseudonymous host ID}"
: "${IMMUNE_GGUF:?Local model path}"
export IMMUNE_HISTORY IMMUNE_HORIZON IMMUNE_DIRECTORY IMMUNE_TESTNET_RPC IMMUNE_MACHINE IMMUNE_GGUF
node --input-type=module -e 'import c from "./site/ten.json" with {type:"json"}; if (c.vault==="CC6V7EXQMJTB5LIS74WM2AGRXQAJBXCPXLZAD3VWD6A5XKIBCVU34JHC")throw Error("Use a new vault and manifest")'
case "$1" in
 consent) node v10/consent.mjs "$KEY" "$PROFILE" "$IMMUNE_HISTORY" "$FINGERPRINT";;
 attest)
   : "${BOOK_EXPORT:?Path to standalone payable export}"
   : "${INVOICE:?Local invoice number}"
   IMMUNE_BOOK=$(mktemp)
   export IMMUNE_BOOK
   trap 'rm -f "$IMMUNE_BOOK" "$IMMUNE_BOOK.odoo"' EXIT
   python3 v10/ledger.py export "$BOOK_EXPORT" "$INVOICE" > "$IMMUNE_BOOK"
   if [ -n "${ODOO_MAPPING:-}" ]; then
     node v10/odoo.mjs "$ODOO_MAPPING" >"$IMMUNE_BOOK.odoo"
     node --input-type=module -e 'import fs from "node:fs";import assert from "node:assert/strict";const read=s=>JSON.parse(fs.readFileSync(process.env.IMMUNE_BOOK+s));assert.deepEqual(read(""),read(".odoo"))'
   fi
   shift
   node v10/worker.mjs attest "$KEY" "$@";;
 *) echo "consent | attest ORDER SEAT..." >&2;exit 2;;
esac
