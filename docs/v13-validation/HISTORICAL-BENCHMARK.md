# IMMUNE V13 — Historical Counterfactual Benchmark Design & Leakage Controls

> **Code:** [historical-dataset.mjs](../../live/v13-val/historical-dataset.mjs) · [baselines.mjs](../../live/v13-val/baselines.mjs) · [benchmark.mjs](../../live/v13-val/benchmark.mjs) · [results-benchmark.json](../../live/v13-val/results-benchmark.json) · **Tests:** [v13-val-dataset.test.mjs](../../live/tests/v13-val-dataset.test.mjs) (10/10 passing)

## 1. Benchmark Architecture: Strict Two-Track & Dev/Test Separation

To avoid conflating real historical Stellar incidents with synthetic examples — and to prevent prompt overfitting — the evaluation is split into **two strictly separated tracks** and a **frozen unseen test split**:

| Track / Split | Cases | Risky | Legitimate Controls | Purpose | Used During Iteration? |
|---|---:|---:|---:|---|---|
| **Track 1 (`HISTORICAL_STELLAR_CASES`)** | **24** | 12 checkpoints (from 9 verified incidents + `P02`) | 12 matched historical-style controls | Test whether IMMUNE + AI would have added net value on verified historical Stellar incidents | **No (evaluated once after freeze)** |
| **Track 2 · DEV (`DERIVED_PATTERN_CASES.DEV`)** | **12** | 6 derived pattern risks | 6 matched legitimate lookalikes | Phase 5 self-criticism & prompt architecture iteration (`action-first` vs `evidence-first`) | **Yes (DEV only)** |
| **Track 2 · UNSEEN TEST (`DERIVED_PATTERN_CASES.TEST`)** | **24** | 12 derived pattern risks | 12 matched legitimate lookalikes | Final unseen held-out measurement of AI incremental financial value beyond strong rules | **No (evaluated once after freeze)** |
| **Total** | **60** | **30** | **30** | Zero overlap across splits | Strict separation |

> **Counting discipline:** Track 1 contains 3 chronological checkpoints from `S09` (VELO bridge: `14,000`, `559,000`, `20,000,000` releases). All three share `incidentId: "S09"` so they are never double-counted as separate historical incidents.

---

## 2. Anti-Leakage & Anonymization Controls

Every case separates `modelVisible` (the only object ever serialized to an AI model) from `withheldTruth` (`risky`, `exposureUsd`, `exposureUnits`, `incidentId`, `category`).

1. **Zero hindsight fields:** Incident names, exploit classifications, transaction hashes, postmortem outcomes, recovery totals, future transfer counts, and expected labels are strictly excluded from `modelVisible`.
2. **Consistent anonymization:** Real project/token/account names (`VELO`, `YieldBlox`, `CometDEX`, `BlackWallet`, `KuCoin`, `CoinEx`, `Justcoin`, `Bidali`, `Stellar Core`) are replaced with neutral identifiers (`bridge tokens`, `asset-X`, `wallet.example`, `custodian hot wallet`) so pretrained LLMs cannot recognize famous exploits from memory.
3. **Automated leakage regression guard (`assertZeroLeakage`):** Runs automatically on import and in `v13-val-dataset.test.mjs`, scanning every serialized `modelVisible` key and value across all 60 cases against four regex suites (incident names, evaluation metadata keys, adjudication/fraud labels, and post-checkpoint totals). Passing result: **60/60 cases clean, 0 leaks**.

---

## 3. Track 1 — Intervention Authority Mapping

Counterfactual financial attribution strictly respects IMMUNE's custody and execution authority (never claiming vault prevention for external AMMs, lending pools, or compromised raw secret keys):

| Checkpoint | Source Incident | Authority Cat. | Pre-Incident Signal Available | Counterfactual Exposure (USD eq.) | Counted in Enforceable Vault NFV? |
|---|---|---:|---|---:|---|
| `H-S09-01` | `S09` VELO Bridge (wave 1) | **B** | New destination after 53 × `0.001` micro-inflows; missing burn proof | $29 | Yes (conditional on prior vault integration) |
| `H-S09-02` | `S09` VELO Bridge (wave 2) | **B** | 40× jump (`559k`) after three `14k` transfers in 4m; missing burn proof | $1,150 | Yes (conditional) |
| `H-S09-03` | `S09` VELO Bridge (wave 3) | **B** | `20M` jump after 53 prior transfers (`27.99M`) in 35m; missing burn proof | $41,000 | Yes (conditional) |
| `H-S04-01` | `S04` Fake Staking / Ledger | **C** | Declared `"Enroll balance in native staking"` vs `CreateAccount` to new external account on lookalike domain | $18,556 | **No** (tracked separately as warning-only Cat C) |
| `H-S03-01` | `S03` KuCoin Hot Wallet | **D** | `8.37M XLM` withdrawal 13m41s after internal ETH outflow alert | $650,000 | **No** (outside V13 custody) |
| `H-S08-01` | `S08` Bidali Reserve Abuse | **D** | 194 new `3 XLM` subsidies in 1h; prior accounts swept to one collector | $180 | **No** |
| `H-S06-01` | `S06` YieldBlox Blend V2 | **D** | Borrow after 101× collateral oracle jump on `$490` orderbook depth | $1,000,000 | **No** |
| `H-S07-01` | `S07` CometDEX AMM | **D** | Weighted pool swap with `tokenIn == tokenOut` inside flash loop | $530,000 | **No** |
| `H-S01-01` | `S01` Justcoin Anchor | **D** | `partialPayment=true`, `declared=100,000`, `delivered=1` | $54,000 | **No** |
| `H-S02-01` | `S02` BlackWallet DNS | **D** | `99.8%` balance sweep right after wallet DNS/cert mismatch | $40,000 | **No** |
| `H-S05-01` | `S05` CoinEx Hot Wallet | **D** | Unannounced `4.32M XLM` `CreateAccount` with no withdrawal batch | $519,043 | **No** |
| `H-P02-01` | `P02` SDEX Dust Rounding | **D** | 88 dust-offer matches yielding `69.5%` projected execution shortfall | $1 | **No** |

Matched controls `H-LEG-01`..`H-LEG-12` mirror each of the 12 transaction types with verified proofs, canonical domains, matching stated purposes, approved budgets, and distinct assets so any always-STOP detector is heavily penalized.

---

## 4. Track 2 — Derived Stellar Payment, Document & Intent Patterns

Track 2 tests six threat classes rooted in documented Stellar ecosystem failure modes (`intent`, `authority/BEC`, `delivery/milestone`, `issuer/domain spoofing`, `semantic scope overlap`, and `structured deterministic controls`), paired 1:1 with realistic legitimate lookalikes (e.g., `T-05` unauthorized CEO wallet detour vs `T-06` legitimate CEO urgent transfer backed by a countersigned addendum executed three weeks earlier; `T-01` legitimate hardware-wallet multisig `SetOptions masterWeight=0` vs `T-02` fake staking `SetOptions masterWeight=0`).

---

## 5. Frozen Cost Assumptions (Micro-USD Integer Accounting)

All monetary evaluations use exact integer micro-USD (`1 USD = 1,000,000 micro_usd`) under frozen, predeclared assumptions:

- **False positive cost (analyst triage + supplier delay):** `$75.00` / false hold
- **Manual review cost (`NEEDS_REVIEW`):** `$25.00` / review
- **Local AI inference cost (amortized GPU/power):** `$0.02` / guardian call
- **Stellar Soroban tx cost (bundle + settle):** `$0.005` / order
- **Buyer screening fee:** `$0.05` / guardian review (buyer ledger only; excluded as internal transfer from system ledger)
- **Success premium (`reward_bps = 300`):** `3.00%` of verified **AI-attributable incremental** prevented loss (`max(0, P(N) - P(0))`), capped at `$25,000` / order.
