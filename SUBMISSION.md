# IMMUNE V12 • Corporate Financial Memory + Permissionless AI Guardians on Stellar

## One line

Every signature was valid — the payment was still wrong. IMMUNE V12 combines fail-closed Soroban vendor memory with permissionless, diverse AI guardians and zero-fee batched Ed25519 ballots so mistaken corporate payments stop before funds move.

## Links

- **Live Product & V12 Verifier:** https://immune-guardian-stellar-v4.vercel.app/#v12
- **90-Second Demo Video (EN/TR subtitles):** https://immune-guardian-stellar-v4.vercel.app/demo.mp4
- **Open-Source Repository:** https://github.com/Foreveranka/immune-protocol
- **Stellar Testnet V12 Vault:** https://stellar.expert/explorer/testnet/contract/CBVLJWCIP275OUEXEJJIURRWJWAOR4YSJL77KNCT3WSEOVRH5JNYL3SR
- **Guardian Kit v0.12.0 (CLI + 15 MCP Tools + Playground):** https://immune-guardian-stellar-v4.vercel.app/guardian-kit.zip
- **V12 Guide & Full Docs:** [V12.md](V12.md) · [TESTNET-EVIDENCE.md](docs/TESTNET-EVIDENCE.md) · [AI-EVALUATION.md](docs/AI-EVALUATION.md) · [ECONOMICS.md](docs/ECONOMICS.md)

## Problem

Even when accounting and treasury both sign a payment, it can still be wrong: a supplier bills the same month under a fresh invoice number, a split invoice exceeds a PO, or an amount jumps above normal vendor history. Once a wallet sends funds on-chain, a monitoring alert is too late.

## What IMMUNE V12 builds

1. **Multi-vendor Corporate Financial Memory (`v12/src/risk.rs`):** Each registered vendor maintains an immutable 9-payment baseline and a paid-only rolling 9-payment window (integer median + MAD outlier check, payee lock, single cap, cumulative budget cap). Rolling memory updates atomically only when a transfer succeeds.
2. **Fail-Closed Policy Invariant:** Permissionless guardians can **never** override deterministic treasury rules. Even with `2/2 ALLOW` votes, `settle()` re-evaluates live vendor risk and holds (`POLICY_HELD · 7`) with zero token movement.
3. **Permissionless Guardians, Blind Exam & Anti-Always-STOP Reputation (`v12/src/lib.rs`):** Ground-truth exam answers stay hidden behind a salted commitment until commit close. Passing guardians qualify for 14 days; live adjudicated specificity drops below 70% automatically disqualify always-STOP actors. Winning quorums enforce model-family diversity (`require_diversity`).
4. **Zero-Fee Guardian Ballots via `submit_bundle`:** Guardians sign domain-separated Ed25519 payloads off-chain (`0` stroops fee to guardians); any relayer submits up to 16 signed ballots in one Soroban transaction verified natively via `ed25519_verify`.
5. **Accountable Reward Lifecycle:** Bookkeeper `assess` reserves up to 3% of verified avoided loss (quality-weighted across STOP voters); owner `veto` restores the pool and cleanly unlocks the prior payment award lock; `reclaim_expired` tracks reclaimed funds separately from `paid` payouts; all persistent/instance keys call `extend_ttl`.
6. **15 MCP Tools & One-Command Self-Service Testnet Playground:** Connect any OpenAI-compatible or local model via `dist/mcp.js` (`immune_v12_*`), or spin up your own isolated Stellar Testnet vault in one command (`node v12/playground.mjs --confirm`).

## Verify in 60 seconds

**In browser (no wallet):** Open https://immune-guardian-stellar-v4.vercel.app/#v12 and click **Verify Live on Stellar Testnet** to check all 7 key settlements, veto, and claims directly against Horizon Testnet.

**From terminal (clean clone, Node 24+):**

```sh
git clone https://github.com/Foreveranka/immune-protocol.git
cd immune-protocol/live
npm ci --ignore-scripts
npm run build
node v12/audit.mjs            # Live Stellar Testnet RPC + WASM pin verification (29 tx)
node v12/audit.mjs --offline  # Archived XDR verification (29 tx)
node v12/playground.mjs --confirm  # Deploy & run your own isolated Testnet V12 vault
```

## Verified Testnet Evidence (29 transactions, ledgers 6485650–6485690)

- **Contract:** `CBVLJWCIP275OUEXEJJIURRWJWAOR4YSJL77KNCT3WSEOVRH5JNYL3SR` · **Optimized WASM:** `54,231` bytes · SHA-256 `f10798b25758c152519ebdf2e3df2443cb735f421ead7621e94397d9a68ba855`
- **Order 0 (`90,000` stroops):** `2/2 ALLOW` batched via `submit_bundle` → **`PAID`** ([`65cd968b`](https://stellar.expert/explorer/testnet/tx/65cd968ba9b52d1122860d63335f36c8f408065e454d65bfb03cb20688f4fe10)), rolling median `100,000 → 99,000`.
- **Order 1 (`124,500` stroops):** `2/2 ALLOW` ([`427171e6`](https://stellar.expert/explorer/testnet/tx/427171e6fad647fcc640ee0e5848e35bb264656ff67d22183fa0f6267d89b7ae)) → **`POLICY_HELD · 7`** ([`3799d5cf`](https://stellar.expert/explorer/testnet/tx/3799d5cf8ed6be5c05594e6528f325cd36882b15e958a5dbed9271a7cd0a0d08)), zero XLM transferred.
- **Order 2 (`90,000` semantic duplicate, fresh ref):** Passes deterministic rules → `2/2 STOP` → **`AI_STOPPED · 2`** ([`5f9bc1c4`](https://stellar.expert/explorer/testnet/tx/5f9bc1c4725d15c0baab4f822b3d8f938c2a6e05dfc0744df1d5ed6a507c11b9)) → `assess2` (`2,700`) → `veto` ([`cf050606`](https://stellar.expert/explorer/testnet/tx/cf05060655f53229f3edde17dfa05f8100b0a74d9baf70be152c1e3279126885), pool restored & award lock cleared).
- **Order 3 (`90,000` duplicate #2):** `AI_STOPPED` ([`8b218e10`](https://stellar.expert/explorer/testnet/tx/8b218e1022b8ee44df040c88c8362b081050d20a6081cfac038fecb93779fd31)) → `assess3` (`prior=0` accepted again!) → **`+1,350`** each claimed by Guardian A ([`cd511274`](https://stellar.expert/explorer/testnet/tx/cd511274167274b64d0c3a75320c981705215130126ee21f473e43b84bb86c75)) and Guardian B ([`2ca01167`](https://stellar.expert/explorer/testnet/tx/2ca011675ced6871d3fcb37af6688f25ce9cf790c94aaad24f29962e8758ab8a)).
- **Tests passing:** 120/120 Rust workspace tests (25/25 V12, 4/4 V11, 16/16 V10), `verify.sh` WASM reproducibility checks, 62/62 Node.js tests.

## Why Stellar

Soroban provides native `ed25519_verify` for gas-efficient batched guardian bundles, deterministic `I256` metering, atomic native XLM/SAC transfers inside the same invocation that updates rolling vendor memory, explicit state-archival `extend_ttl`, and low-latency finality that makes a 25-second pre-settlement review window practical.

## Honest scope & provenance

This is a Stellar Testnet prototype using synthetic invoices and stroop test amounts. The published 29-tx trial used scripted period reviewers under one operator (guardian ballot tx fees `0`). On the 96-case blinded synthetic benchmark (`live/v12/benchmark.mjs`), V10 rules alone scored `66.67%` F1, extended rules `75.61%`, offline semantic heuristics `60.00%`, and V12 hybrid `95.74%`. A real local `Qwen2.5-0.5B-Instruct` GGUF control (`benchmark12-qwen.json`) collapsed to `96/96 STOP` (`0%` specificity), empirically demonstrating why V12's balanced blind exam and live specificity cutoff are mandatory before trusting small models. No mainnet funds, production ERP write-back, hardware TEE attestation, or third-party security audit are claimed. Earlier V3–V11 experiments remain preserved in the repository.
