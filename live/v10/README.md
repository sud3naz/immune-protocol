# IMMUNE V10 • Operator manual

Use Node 24+, Python 3.11+ and a standalone Beancount 3.2.3 file. Start in the directory containing package.json and site/. No key is needed for the recorded trial.

```sh
npm ci --ignore-scripts
npm run build
node v10/offline.mjs
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install beancount==3.2.3
python3 v10/test_ledger.py
python3 v10/ledger.py export v10/trial.beancount V10-002
node v10/mcp-smoke.mjs
sh v10/reconcile.sh
cat v10/trial.beancount v10/settlements.beancount > /tmp/immune-trial.beancount
bean-check /tmp/immune-trial.beancount
bean-query /tmp/immune-trial.beancount 'SELECT account, sum(position) GROUP BY account'
```

The optional last command requires beanquery. Offline verification checks signed policy, seed envelope, invoices, signed reports, settlement envelopes and archived metadata. For inclusion use the live checks while RPC history is available. The stdio MCP tool immune_memory_v10 accepts an id from 0 through 2. Launch node dist/mcp.js from this directory.

## Source and sink

Use a dedicated posted XLM payables export. Copy the format in trial.beancount. One positive service expense and an equal negative payable per invoice, unique supplier plus invoice, a 32-byte random nonce retained on re-export, a recipient and a Unix expiry. Dates should reflect the reporting period. Keep the books and signing keys private. Do not put actual records into site/ or this repository. The included demo uses entirely synthetic inputs.

reconcile.sh reads the three published test orders. It generates a separate journal only after the live audit, including transaction metadata, verifies all rows. Include that generated file once, never append its contents repeatedly. The ledger.py post subcommand accepts trusted audit output only. Do not pipe untrusted JSON to it. A held order leaves a liability open. Replacement of an existing journal is intended for this fixed batch. No general ledger credentials, write permissions or hosted ERP are needed.

## Separate control domains

Provision a fresh Testnet deployment with a new owner, panel, five guardians, three witness keys and two accounting keys. Keep each key under the control of its own principal. Never give the orchestrator private key material. Use one persistent working directory per signer. Do not reuse the GitHub demo secrets.

1. On each host run node v10/worker.mjs init /absolute/private/key and send only the public key. The deployer runs node v10/configure.mjs ERP TREASURY A B C with public keys. Supply those constructor fields when deploying the V10 WASM. Point site/net.json and site/ten.json at the new owner, approved proof deployment, engine, WASM and vault. A different proof implementation requires explicit code review and pinning. The demonstration deployment scripts in the full repository are single-owner fixtures.
2. Have each organization prepare an object with lei, domain, custody, key and expires. Use the legal entity's current LEI, a registrar-reviewed DNS name, a reviewed custody group and a Unix timestamp within seven days. Run node v10/registry-cli.mjs prove record.json /absolute/private/key. Each organization publishes its response over HTTPS at /immune-operator-v10.json. Review the domain and custody evidence manually. Do not feed untrusted hosts to registrar tools.
3. Two registrars independently run node v10/registry-cli.mjs review directory.json baseline.json >plan.json with the three ordered records and a new plan following site/plan10.json. Compare fingerprints separately with each witness. The history must reference a successful nine-payment Testnet batch. Missing parent data stops enrollment. A shared corporate parent or custody identifier fails review.
4. Install model dependencies via npm ci --prefix v7 --ignore-scripts. Set KEY, PROFILE, FINGERPRINT, IMMUNE_HISTORY, IMMUNE_HORIZON, IMMUNE_DIRECTORY, IMMUNE_TESTNET_RPC, IMMUNE_MACHINE, IMMUNE_GGUF as environment variables on each host. Use absolute private paths, separate HTTPS data sources and the pinned Qwen2.5 0.5B Instruct Q4_K_M GGUF. Run sh v10/operator.sh consent >consent.json. With the three public consents, node v10/assemble.mjs plan.json history.json a.json b.json c.json checks the packet before the owner and both registrars authorize enroll.
5. The accounting and treasury signers each independently export and inspect the same bill and run node v10/books.mjs KEY BILL. The coordinator validates both via node v10/register.mjs BILL ERP_SIG TREASURY_SIG. Post the resulting invoice and request its reference through the vault owner. Before the 210-second voting window ends, set BOOK_EXPORT and INVOICE locally and run sh v10/operator.sh attest ORDER SEAT... on each witness. Check assignments in src/nine.ts. Send only the individual signed lines to the respective guardians. Each guardian uses IMMUNE_BOOK, IMMUNE_HISTORY, IMMUNE_APPROVED_JOIN (a fingerprint file), IMMUNE_DIRECTORY, IMMUNE_HORIZON and its own local signer with node v10/submit.mjs check ORDER SEAT A.json B.json, followed by submit in place of check. Settle after the voting window and before order expiry.

Each witness runs the same fixed approval-note experiment. Real invoice narrative extraction, independent hardware attestation, durable cross-host equivocation monitoring and a production key lifecycle are outside this pilot. The platform operator controls every demo job. Boot identifiers are signed by witnesses and have no manufacturer attestation.

## Optional Odoo 19 validation

For a database supporting JSON-2, check its /doc for account.move fields, currency precision and access rights. Set ODOO_APPROVED_ORIGIN to the exact reviewed HTTPS origin and ODOO_API_KEY through the operator's secret manager. Use a read-only account and a private mapping file with origin, database, numeric company, partner and move IDs, and bill (the seven-field export object). The approved local mapping supplies recipient and supplier. Odoo alone cannot verify the recipient address. Run node v10/odoo.mjs /private/mapping.json > /private/validated.json immediately before both book signers sign the output. Optionally set ODOO_MAPPING for an extra check in operator.sh. Use XLM amounts up to 100 with seven decimal places or fewer. A later concurrent ERP change is possible. No Odoo write-back. Tested with simulated JSON-2 replies only.

For a new deployment, export a live settlement using node v10/payable.mjs BOOK_EXPORT INVOICE ORDER SETTLE_HASH PAIRS_JSON PLAN. Provide the same reviewed directory and history settings. PAIRS_JSON contains the ordered pairs grouped by guardian seat, as in one order of site/ten-records.json. This path requires a directory-reviewed vault, verifies the Stellar receipt and emits one import entry on stdout for a payment or an empty result for a hold. Store one file per transaction hash and deduplicate invoice IDs in the accounting system before import. The live proof reader is limited to three participating guardian votes or more and first attempts without a prior payment. The alternative deployment path has not been exercised with external organizations.
