# IMMUNE evidence map · 28 December 2026

IMMUNE screens outgoing corporate payments between authorization and settlement. All examples use synthetic records and Testnet funds. The central safety condition is simple. Even a unanimous ALLOW vote cannot authorize a payment outside the vendor mandate.

| Version | What can be checked | Limits |
|---|---|---|
| [V10](../V10.md) | [Testnet vault](https://stellar.expert/explorer/testnet/contract/CC6V7EXQMJTB5LIS74WM2AGRXQAJBXCPXLZAD3VWD6A5XKIBCVU34JHC), [manifest](../live/site/ten.json), [archive](../live/site/archive10.json). Paid 90,000 stroops, held 124,500 for amount and 100,000 for recipient. | All 18 recorded model responses were ALLOW. The guards explain both holds. |
| [V11](../V11.md) | [Separate Testnet vault](https://stellar.expert/explorer/testnet/contract/CD53GL7U5UGEXGNYM6K4NVD7FTJBW4GZCCF3DKR6GUYKFK4675QRZUNB), [manifest](../live/site/eleven.json), [40 transaction records](../live/site/archive11.json). Open exams, direct votes, two paid invoices, two duplicate holds, assessments, claims and fee bumps. | Test actors were under common administration. The local model passed its exam but missed both paid examples on a [four-note probe](../live/site/probe11.json). |
| [V12](../V12.md) | [Unified vault](../v12/src/lib.rs), [risk logic](../v12/src/risk.rs), [Testnet manifest](../live/site/twelve.json), [receipts](../live/site/trial12.json), [archive](../live/site/archive12.json) and [96-case evaluation](../live/site/benchmark12.json). | The demonstration used scripted billing-period checks and a common operator. Neither the signatures nor the offline benchmark establish live LLM inference or independent administration. |

## Phase 8 verification

The rebuilt contract blocks revoked guardians from completing pending exams, entering new exams or voting. It tracks reclaimed rewards separately from guardian payouts and releases a prior payment for reassessment only if the expired award had no payouts. The client accepts one decision and the audit fails if the deployment manifest is missing.

The Phase 8 build is 54,231 bytes with SHA-256 `f10798b25758c152519ebdf2e3df2443cb735f421ead7621e94397d9a68ba855`. The [29 transactions](TESTNET-EVIDENCE.md) for the [Phase 8 Testnet vault](https://stellar.expert/explorer/testnet/contract/CBVLJWCIP275OUEXEJJIURRWJWAOR4YSJL77KNCT3WSEOVRH5JNYL3SR) span ledgers 6485650–6485690. Both audit modes check the local WASM digest. Live RPC also checks deployed code and ledger inclusion.

Tests passed · V12 Rust 25/25 · Rust workspace 120/120 · Node.js 62/62.

## Recheck without signing

Run from the repository root with Node 24+ and npm. Dependency installation needs network access. After the build these checks work offline.

```sh
cd live
npm ci --ignore-scripts
npm run build
node v10/offline.mjs
node v11/audit.mjs --offline
node v12/benchmark.mjs --offline
node v12/audit.mjs --offline
```

From `live/`, run `node v11/audit.mjs` and `node v12/audit.mjs` to check Testnet RPC history. Resets or retention limits may prevent live verification. Record the live and offline results separately. Run `node v12/benchmark.mjs` for automatic mode selection. With both `IMMUNE_MODEL` and `IMMUNE_BASE` set, it sends cases to that endpoint. Leave both unset for the scripted benchmark.

## Deploy a separate Testnet vault

From `live/`, `node v12/playground.mjs --confirm` creates disposable accounts and submits Testnet transactions. It saves a separate run under `~/.immune-v12/playground`. Audit it with `node v12/audit.mjs --offline --sandbox-dir "$HOME/.immune-v12/playground"`.

## Benchmark limits

The published benchmark uses hand-written semantic heuristics. C caught 45 of 48 intended holds with one false hold in 48 legitimate payments. A+ caught 31 with three false holds. The corpus has deliberately balanced labels and visible source. No production loss estimate or model superiority follows.

Read [architecture](ARCHITECTURE.md) for the execution path, [decisions](DECISIONS.md) for alternatives, [trust](TRUST-MODEL.md) for assumptions, [research](RESEARCH.md) for errors and live model commands, [economics](ECONOMICS.md) for receipts and [hackathon](HACKATHON.md) for a review sequence.
