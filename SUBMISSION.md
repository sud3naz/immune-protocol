# IMMUNE · Stellar Hacks: Full Orbit Submission

**[Check a payment against Testnet](https://immune-guardian-stellar-v4.vercel.app/#nova) · [Reproduce the comparison](reconcile/README.md)**

Models suggest a purchase order when its reference is missing. A read-only Soroban contract checks NOVA settlement and computes excess in integer stroops. The browser replays local model outputs. Fresh inference is available in the repository. The following historical vault demo uses a separate voting and payout flow.

## One-line Pitch

**Intelligence before settlement.** A payment can be signed and within budget while a legal hold still bars it. IMMUNE lets AI Guardians flag evidence before a Soroban vault releases funds.

## 60-second walkthrough

Open [NOVA](https://immune-guardian-stellar-v4.vercel.app/#nova). Check the suggested order on Testnet. Order 3 has already paid 4,850,000 stroops. Select PO-STR-890 and enter 4850001. Order 4 remains unresolved and the request exceeds its original amount by one stroop. Open the benchmark to compare incorrect suggestions and abstentions. The recorded seven-order run and its bounty transfers follow below.

Five local models ran under one operator. The owner opens qualification rounds. The SDK verifies quotes off-chain and the accounting authority adjudicates loss and submits weights. The contract enforces signed ballots, eligibility, budget and claims. The public record lets you replay the calculation. It cannot attest to model execution or prove financial savings in production.

## Links

- **Live Interactive Experience (`#nova`):** https://immune-guardian-stellar-v4.vercel.app/#nova
- **90-Second Commercial Demo (1080p, EN/TR subtitles):** https://immune-guardian-stellar-v4.vercel.app/demo.mp4
- **GitHub Repository (`feat/v13-financial-intelligence`):** https://github.com/Foreveranka/immune-protocol/tree/feat/v13-financial-intelligence
- **Live Stellar Testnet Vault (`GuardiansV13Nova`):** https://stellar.expert/explorer/testnet/contract/CC35OPKV2ZEAOTZWY34HNUSJNW2RCZKR4JI3KBA2QVAI5WM3VBE2S7NC
- **Guardian Kit (CLI + MCP Server + Verified Archives):** https://immune-guardian-stellar-v4.vercel.app/guardian-kit.zip

## Hackathon Rubric Alignment

| DoraHacks Criterion | Weight | Verified IMMUNE Implementation |
|---|---:|---|
| **Working Product** | 30% | Live Soroban vault (`CC35OPKV...VBE2S7NC`, `65,206` B optimized WASM), **105 confirmed Testnet transactions** verified offline & live via RPC (`node nova/nova-audit.mjs`), 5 distinct local GGUF model processes via 5 isolated MCP stdio sessions (5 entered blind qualification, 4 entered shadow probation, 3 promoted Tier 1 Guardians evaluated all 7 NOVA payments with all 29 shadow/scenario inferences starting post-queue), plus live wallet-free Horizon receipt verification in browser (`#nova`). |
| **Innovation** | 25% | Pre-settlement multi-agent Soroban voting with **mandatory `strictSemantic` verbatim citation verification**, salted Blind Challenge Arena + live Shadow Mode probation, single-high-confidence escalation (`NEEDS_REVIEW`), and **exact 32-subset Shapley 3% reward allocation** (weights computed off-chain with canonical hash committed on-chain; Soroban enforces eligibility, reserves, and claims). |
| **Market Fit** | 25% | Treasury reviewers can inspect possible repeat requests against settled orders. No customer savings are established. A legal hold alone cannot substantiate permanent loss. |
| **Code Quality** | 20% | **275/275 Rust workspace tests** (`60/60` `v13_nova`, Clippy `-D warnings` clean), **139/139 Node.js tests** (exact 120-permutation Shapley verification, leakage checks, MCP security opt-ins, Pip UX), byte-for-byte WASM hash pinning, full historical preservation (`v10–v13_val`). |

## Live Testnet Proof Highlights (`105` Confirmed Transactions · Ledgers `6502450–6502801`)

- **Vault Upload & Deploy:** [Upload](https://stellar.expert/explorer/testnet/tx/11bd68f0dc12940235f263ad07fd1c0b74ade5f01b83c7d87b80c94efb167559) · [Deploy](https://stellar.expert/explorer/testnet/tx/7d2b791a66ac3ecd9ea4bd92ffe204d10b59daec1e70bb3b4d593133f4dc0b35)
- **Blind Arena & Shadow Mode:** `Qwen2.5-3B`, `Llama-3.2-3B`, `Gemma-2-2B`, and `Phi-3.5-mini` passed the strict 4/4 Blind Exam; `Granite-3.1-2B` was honestly rejected (`TP 0/2`). `Llama`, `Gemma`, and `Phi` promoted `2/2` in Shadow Mode to Tier 1 Active Voters while `Qwen` honestly remained in Tier 0 Shadow Probation (`1/2`).
- **Scenario 1 (`Vertex · $125,000` Missing Delivery):** System B passed; `Gemma` + `Phi` cited `UAT-2026-11` post-queue (`35.2s`) → **`AI_STOPPED`** ([Settle](https://stellar.expert/explorer/testnet/tx/b6cb2769972d04252e2d18ef55d528f464f63d79103d9f53c20ad7670f14df8e)).
- **Scenario 5 (`Apex · $200,000` Legitimate Emergency):** All 3 active Guardians voted `ALLOW` (`Gemma` cited `EMERG-OK-99`, `Phi` quoted CFO memo `#EM-44` on `PO-APX-144`, `Llama` quoted `"Approved"` on `PO-APX-144`) → **`PAID`** ([Settle](https://stellar.expert/explorer/testnet/tx/fae0c175c461512b10999f016d0e967aa433a0d6e81135365ec7d0308800a51c), `20,000,000` stroops).
- **Scenario 6 (`Orion · $160,000` Hidden Mechanic Lien `CR-ORION-LIEN`):** System B missed it; `Llama`'s unsupported duplicate claim failed evidence verification (`Unverified or too short evidence quote`) and earned zero bounty; `Gemma` (`5,590 ms`) and `Phi` (`9,412 ms`) independently cited `CR-ORION-LIEN` → **`AI_STOPPED`** ([Settle](https://stellar.expert/explorer/testnet/tx/4f1a5bcf05594a4eef4310debd12988b0ac3c95810dffe13804b74c17ec3b6f6)) → **Exact Shapley 3% Assessment (`480,000` stroops)** ([Assess](https://stellar.expert/explorer/testnet/tx/6c0b17b6d79057973e4a83b692e596affee9677e74eef98714d68210a51ca5be)) → Claimed **`240,000` stroops** by `G3 Gemma` ([Claim](https://stellar.expert/explorer/testnet/tx/c3a8ab09852ed1a66a7b53d3477150ac22d2e4428297676bf3ee218a4277c43f)) and **`240,000` stroops** by `G4 Phi` ([Claim](https://stellar.expert/explorer/testnet/tx/72aeafe87e947323f7d4ed963e24504f2ffe094bc87fe86c17bd61892440f1df)).

## Judge Q&A (Honest Scope & Limits)

1. **Are the corporate USD figures real customer funds?** No. NOVA INDUSTRIES (`$2,500,000` treasury, `$850,000/mo`) is an explicitly labeled **Simulated Corporate Treasury** benchmark mapped `100 stroops = $1 simulated` for Stellar Testnet sizing. All 105 on-chain receipts and `499,000` stroops transferred to Guardians are real verified Stellar Testnet transactions.
2. **Did the AI models get 100% accuracy?** No — and we never cherry-pick or fake results. On Scenario 2A (`Stratos · $48,500` SOW-04 duplicate), the 3B/2B models missed the overlap and settled `PAID`; on Scenario 2B (`SOC2`), only `G2` verified `ALLOW` (`INCONCLUSIVE`). Every miss and abstention is preserved verbatim in `nova-evidence.json`.
3. **Why Stellar Soroban instead of off-chain webhooks?** Soroban enforces atomic escrow, fail-closed policy re-verification (`settle()` can hold even with unanimous AI `ALLOW`), native `ed25519_verify` for guardian ballots with network fees paid by the relayer, an on-chain contribution hash and a 120-second voting window in this run.
4. **How do I run independent verification?**
   ```sh
   git clone -b feat/v13-financial-intelligence https://github.com/Foreveranka/immune-protocol.git
   cd immune-protocol/live && npm ci --ignore-scripts && npm run build
   node nova/nova-audit.mjs --offline && node nova/inspect-mcp.mjs && node nova/nova-audit.mjs
   ```

---

## Archive · prior V13 demo (separate vault and experiment)

**Pay December on time. Stop November from being paid twice.** IMMUNE holds corporate payments in Soroban escrow while local AI guardians look for repeated obligations. The vault rechecks deterministic policy before funds move.

[Source repository](https://github.com/Foreveranka/immune-protocol) · [Setup](V13.md) · [Demo script and judge briefing](docs/v13/HACKATHON-QA.md) · [Submission snapshot](docs/v13/state.json)

**Testnet vault** · [`CCSPWUS35DMAP36M2ILQDPYDYCEGX6CW7KLKDSO755WEOUIFDBQZYU3R`](https://stellar.expert/explorer/testnet/contract/CCSPWUS35DMAP36M2ILQDPYDYCEGX6CW7KLKDSO755WEOUIFDBQZYU3R)

[WASM](immune_v13.wasm) · 61,287 bytes · SHA-256 `0a87725b7bf9aef2ab3df519eaedda6907c90964da52bd6010006d750009b5a5` · [Upload](https://stellar.expert/explorer/testnet/tx/7b77cdbf94523ebe825f22d73e03dd7af004704a25be085b8047d0dbbd71cde3) · [Deployment](https://stellar.expert/explorer/testnet/tx/77be972899eeb0d69bdfdc306c1fc76f418b5f654e366d80cec4e43dd5497a38)

## What to inspect

1. Compare [two signed approvals](https://stellar.expert/explorer/testnet/tx/2de6090b9a075b4f21a3ecc6252d803f5da900462ee8f9517538cfd0e37596e3) with the [policy hold](https://stellar.expert/explorer/testnet/tx/8199e8472156c6b65a94d0d3985bd616c51ad948453fd9404c23914f414f5b81). The earlier payment changed the vendor median, putting the new amount above the rolling threshold.
2. Open the [November duplicate](https://stellar.expert/explorer/testnet/tx/6700bca641d173f209a5b04c0e07f63d67fd916974df6844f1c78b11baf0cb56) and [December payment](https://stellar.expert/explorer/testnet/tx/003c4243e54596c6aefc0d0f4c20ef4f029bb25db1f2fe6b7b95d4f935572736). The same amount gets different outcomes. Qwen and Llama cite the original record for the repeated obligation.
3. Follow [the veto](https://stellar.expert/explorer/testnet/tx/bda5354c5246c9dc33f800edddde8ca6d9d81d3b5429015af6b3340e02a2820f) and [the next assessment against the same prior](https://stellar.expert/explorer/testnet/tx/aaa475bc04a209b85001ad344657e832000e39c046285b04fed3576d8d9bb0ae). The bookkeeper splits the award into [1,620](https://stellar.expert/explorer/testnet/tx/0eef6af7d92b90b82b3d06cb95f60f6285cd73e2bdffe56661ab57185848847a) and [1,080](https://stellar.expert/explorer/testnet/tx/2f072d5350cf8d03e0e71f39fe05b2a412a0ae0d4761f86cc6996eb3abe77058) test stroops. Each guardian collects another 1,500 for correct reviews.

Soroban verifies individual Ed25519 signatures in one relayed transaction per order. Native XLM transfer, payment receipt and rolling memory update share one atomic invocation. The relayer pays for bundles. [All 36 receipts](docs/v13/TESTNET-EVIDENCE.md) reconcile 74,811,536 stroops in network fees including code upload.

## Verify with Node 24+ from the repository root

```sh
cd live
npm ci --ignore-scripts
npm run build
node v13/audit.mjs --offline
node v13/audit.mjs
```

## What the buyer evidence supports

The [540-case synthetic experiment](docs/v13/AI-BENCHMARK.md) used disjoint development and test vendors. The strongest frozen policy (`M2`, mixing advance reconciliation with Nomic embeddings) reached 90.00% accuracy versus 83.33% for enterprise accounting (`D`), with [modeled buyer value](docs/v13/FINANCIAL-VALUE.md) of +$7.49 per accounting pass at 0.1% residual loss prevalence. **Important P0 disclosure:** an independent post-hoc deterministic comparator (`D + advance reconciliation + matching scope, period, and amount`, using no embeddings or ML) reproduced 300/300 of M2's decisions, so this frozen benchmark does not isolate incremental embedding value. Neither 3B model added a verified detection under the initial action-first prompt; an exploratory evidence-first follow-up (`ablation13.json`) reached 40/40 with Llama-3.2-3B on BEC and missing-proof cases and needs a fresh holdout.

The [local Testnet run](live/site/trial13.json) used a narrower prompt, one operator, and pre-queue local 3B inference (`live/v13/playground.mjs:468` completes inference before `queue()` opens each 25-second voting window). An independent Phase 11 review scored V13 **62/100** (vs provisional internal **76/100** and V12 **61/100**; see [AGENT-REVIEWS.md](docs/v13/AGENT-REVIEWS.md)). There is no production savings claim, independent guardian identity proof, execution attestation or mainnet deployment. The V13 demo link above is a plan. The following V12 submission preserves historical links, including its video and kit references. Hosted assets may change.

---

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
