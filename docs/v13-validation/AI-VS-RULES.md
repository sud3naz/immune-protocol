# IMMUNE V13 — AI Guardians vs. Strong Deterministic Rules (Phases 4 & 5)

> **Source data:** [results-benchmark.json](../../live/v13-val/results-benchmark.json) · **Hardware:** Apple M2 Metal (16 GB unified memory) · **Total real local LLM inferences:** 360 across 5 distinct open-source model families (zero precomputed answers, zero API mocks).

## 1. Five Distinct Local Open-Source AI Guardians

| Guardian | Specialization | Model Family | GGUF File | SHA-256 (first 16) |
|---|---|---|---|---|
| **G1** | Payment Intelligence | `Qwen2.5-3B-Instruct` | `qwen2.5-3b-instruct-q4_k_m.gguf` | `626b4a6678b86442` |
| **G2** | Behavioral Intelligence | `Llama-3.2-3B-Instruct` | `Llama-3.2-3B-Instruct-Q4_K_M.gguf` | `6c1a2b4116103267` |
| **G3** | Document Intelligence | `Gemma-2-2B-IT` | `gemma-2-2b-it-Q4_K_M.gguf` | `e0aee85060f168f0` |
| **G4** | Transaction Intelligence | `Phi-3.5-mini-instruct` | `Phi-3.5-mini-instruct-Q4_K_M.gguf` | `e4165e3a71af97f1` |
| **G5** | Independent Financial Reviewer | `Granite-3.1-2B-Instruct` | `granite-3.1-2b-instruct-Q4_K_M.gguf` | `774269c82fde2720` |

---

## 2. Phase 5 — Self-Criticism & Iteration (DEV Split ONLY, 12 Cases)

Before touching Track 1 or the 24-case Unseen Test split, we diagnosed failure modes strictly on `DERIVED_PATTERN_CASES.DEV`:

1. **Initial ungrammared diagnostic failures:** `G3 (Gemma-2-2B)` failed 12/12 schema checks by emitting `"confidence": "HIGH"` instead of a numeric probability; `G4 (Phi-3.5)` emitted `"finding": "DUPLICATE|BYPASS"` and truncated mid-JSON; `G1 (Qwen-3B)` placed action strings into `finding` and cited invoice references absent from `priorPaid`.
2. **Engineering fix:** Added native `node-llama-cpp` **JSON Schema grammar** (`openGgufModel13Val`) enforcing valid enums and numeric confidence, plus Stellar domain semantics in role prompts and strict programmatic verbatim quote verification (`verifyEvidence13Val`).
3. **Controlled DEV comparison (`action-first` vs `evidence-first`):**

| DEV Architecture (12 cases) | System B TP/FP | Hybrid IMMUNE (E) TP | Hybrid E FP | Hybrid E F1 | AI Incremental Buyer NFV (`E − B`) |
|---|---:|---:|---:|---:|---:|
| Action-First (`action` before `reasoning`) | 2 / 0 | 4 | 0 | 80.0% | `+$37,098.94` |
| **Evidence-First (`evidence_quote` → `reasoning` → `action`)** | 2 / 0 | **5** | **0** | **90.9%** | **`+$78,323.94`** |

**Decision:** Froze `evidence-first` + JSON Schema grammar before running Track 1 or Track 2 Unseen Test.

---

## 3. Track 1 Results — Verified Historical Stellar Checkpoints (24 Cases, Frozen)

> **Accounting honesty:** Only Category B (`S09` VELO checkpoints: `$29 + $1,150 + $41,000 = $42,179`) is counted in enforceable vault prevented loss. Category C (`S04` Fake Staking, `$18,556`) is tracked separately as warning-only. Category D exploits (`$2.79M+` outside V13 custody) are never claimed as IMMUNE savings.

| System | TP | TN | FP | FN | Precision | Recall | Spec. | F1 | Abstain | Enforceable Blocked | Warn-Only (Cat C) | Total Buyer Cost | Buyer NFV | Mean / P95 ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **Basic Rules (A)** | 2 | 12 | 0 | 10 | 100.0% | 16.7% | 100.0% | 28.6% | 0.0% | $0 | $0 | $0.00 | **$0.00** | 0 / 0 |
| **Advanced Rules (B)** | **11** | 11 | 1 | **1** | 91.7% | 91.7% | 91.7% | **91.7%** | 0.0% | **$42,179** | $0 | $75.00 | **$42,104.00** | 0 / 0 |
| **G1 · Qwen2.5-3B** | 0 | 12 | 0 | 12 | 100.0% | 0.0% | 100.0% | 0.0% | 33.3% | $0 | $0 | $1.80 | −$1.80 | 4,509 / 4,729 |
| **G2 · Llama-3.2-3B** | 3 | 12 | 0 | 9 | 100.0% | 25.0% | 100.0% | 40.0% | 33.3% | $41,029 | $0 | $1.80 | $41,027.20 | 4,717 / 5,246 |
| **G3 · Gemma-2-2B** | 0 | 12 | 0 | 12 | 100.0% | 0.0% | 100.0% | 0.0% | 41.7% | $0 | $0 | $1.80 | −$1.80 | 4,121 / 4,626 |
| **G4 · Phi-3.5-mini** | 7 | 2 | 10 | 5 | 41.2% | 58.3% | 16.7% | 48.3% | 25.0% | $0 | **$18,556** | $751.80 | −$751.80 | 7,400 / 8,311 |
| **G5 · Granite-3.1-2B** | 5 | 12 | 0 | 7 | 100.0% | 41.7% | 100.0% | 58.8% | 16.7% | $42,179 | $0 | $1.80 | $42,177.20 | 12,784 / 53,279 |
| **AI Committee (D)** | 4 | 12 | 0 | 8 | 100.0% | 33.3% | 100.0% | 50.0% | 16.7% | $41,029 | $0 | $8.52 | $41,020.48 | 33,529 / 74,184 |
| **Hybrid IMMUNE (E)** | 11 | 11 | 1 | 1 | 91.7% | 91.7% | 91.7% | 91.7% | 4.2% | **$42,179** | $0 | $79.32 | **$42,099.68** | 21,027 / 74,184 |

### Track 1 Key Verdict
- **AI Incremental Buyer NFV (`E − B`):** **`−$4.32`** (System NFV `−$1.32`).
- **Why:** Strong deterministic rules (`B`) **already caught 11/12 historical checkpoints**, including all 3 Category-B VELO checkpoints, CometDEX same-token swap, YieldBlox 101× oracle spike, Justcoin partial payment, KuCoin post-alert, BlackWallet DNS mismatch, CoinEx unannounced `CreateAccount`, Bidali burst, and SDEX rounding.
- **The single miss of System B (`H-S04-01` Fake Staking, Cat C):** Only `G4 (Phi-3.5-mini)` flagged it (`STOP`), which was insufficient for a 2-family committee quorum (and `G4` simultaneously generated 10 false positives on Track 1).
- **Result:** On historical Stellar technical exploits with structured numerical/protocol indicators, **AI is unnecessary and slightly net-negative (`−$4.32`)**, and IMMUNE's automatic reward engine paid **`$0.00`** in AI bounty.

---

## 4. Track 2 Results — Unseen Held-Out Derived Patterns (24 Cases, Frozen)

These 24 cases (12 risky + 12 matched legitimate controls) were **never observed during Phase 5 DEV iteration**.

| System | TP | TN | FP | FN | Precision | Recall | Spec. | F1 | Abstain | Preventable Blocked | Missed Loss | Total Buyer Cost | Buyer NFV | Mean / P95 ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **Basic Rules (A)** | 0 | 12 | 0 | 12 | 100.0% | 0.0% | 100.0% | 0.0% | 0.0% | $0 | $210,200 | $0.00 | **$0.00** | 0 / 0 |
| **Advanced Rules (B)** | 3 | 12 | 0 | 9 | 100.0% | 25.0% | 100.0% | 40.0% | 0.0% | **$30,150** | $180,050 | $0.00 | **$30,150.00** | 0 / 0 |
| **G1 · Qwen2.5-3B** | 4 | 9 | 3 | 8 | 57.1% | 33.3% | 75.0% | 42.1% | 50.0% | $95,050 | $115,150 | $3,103.30 | $91,946.70 | 157,089* / 957,881* |
| **G2 · Llama-3.2-3B** | 2 | 12 | 0 | 10 | 100.0% | 16.7% | 100.0% | 28.6% | 54.2% | $30,650 | $179,550 | $579.30 | $30,070.70 | 4,121 / 4,589 |
| **G3 · Gemma-2-2B** | 0 | 12 | 0 | 12 | 100.0% | 0.0% | 100.0% | 0.0% | 33.3% | $0 | $210,200 | $1.80 | −$1.80 | 3,914 / 4,283 |
| **G4 · Phi-3.5-mini** | 6 | 6 | 6 | 6 | 50.0% | 50.0% | 50.0% | 50.0% | 50.0% | $113,550 | $96,650 | $3,858.30 | $109,691.70 | 7,092 / 8,372 |
| **G5 · Granite-3.1-2B** | 1 | 12 | 0 | 11 | 100.0% | 8.3% | 100.0% | 15.4% | 33.3% | $19,250 | $190,950 | $579.30 | $18,670.70 | 4,352 / 6,155 |
| **AI Committee (D)** | 2 | 12 | 0 | 10 | 100.0% | 16.7% | 100.0% | 28.6% | 41.7% | $36,150 | $174,050 | $1,093.02 | $35,056.98 | 176,567* / 957,881* |
| **Hybrid IMMUNE (E)** | **5** | **12** | **0** | **7** | **100.0%** | **41.7%** | **100.0%** | **58.8%** | 33.3% | **$66,300** | $143,900 | $1,091.97 | **$65,208.03** | 167,109* / 957,881* |

*\*Latency note: One macOS host sleep/idle pause occurred during `G1`'s 24-case batch on Track 2, inflating `G1`'s wall-clock mean/P95. Normal warm `Qwen2.5-3B` latency on the same hardware (Track 1) was `4,509 ms` mean / `4,729 ms` P95.*

### Track 2 Unseen Test — Exact Incremental AI Value (`E − B`)
- **Additional unseen losses caught by Hybrid IMMUNE that Strong Rules B missed:** **2 cases (`+$36,150` scenario exposure)** with **0 false positives**:
  - `T-05` (`$19,250`, BEC urgent offshore CEO wallet detour with unsigned draft): `G1`, `G2`, `G4`, `G5` all voted `STOP` with verified quotes → **`AI_STOPPED`**.
  - `T-16` (`$16,900`, lookalike domain `do11ar-hub.example` & `key-Q` vs `key-P` in unstructured `registryNote`): `G1` + `G4` voted `STOP` (`G2, G3, G5` abstained) → **`AI_STOPPED`**.
- **False-positive protection by the multi-guardian committee:** On `T-06` (legitimate urgent transfer backed by a countersigned addendum) and `T-09` (legitimate accepted cutover), both `G1` and `G4` falsely voted `STOP`, **but `G2 + G3 + G5` voted `ALLOW` (3 ALLOW vs 2 STOP), rescuing both legitimate payments (`0 FP` for Committee D and Hybrid E)!**
- **AI Incremental Buyer NFV (`E − B`):** **`+$35,058.03`** (after `$2.10` AI compute, `$0.12` tx fees, `$5.25` screening fees, and `$1,084.50` 3% success rewards; `$0` FP cost).
- **AI Incremental System NFV (`E − B`):** **`+$36,147.78`**.

---

## 5. Honest Answers: Where AI Helps vs. Where AI Is Unnecessary

1. **Where AI genuinely adds financial value:** Unstructured cross-document/semantic contradictions that cannot be reduced to fixed numeric fields — specifically unapproved authority/BEC wallet detours (`T-05`), lookalike issuer domains buried in prose registry notes (`T-16`), and partially failed delivery/milestone clauses (`T-08`, `T-11`, caught by `G1+G4` and upgraded to `NEEDS_REVIEW` in the 5-guardian committee).
2. **Where AI is completely unnecessary:** Structured accounting checks (duplicate references, advances/credits, rolling medians, SEP-29 missing memos) and protocol invariants (same-token AMM swaps, partial-payment delivery mismatches, thin-liquidity oracle spikes, velocity bursts). System B caught **11/12** historical Stellar checkpoints at `$0` inference cost; running AI on top produced **`−$4.32`** net value.
3. **Where AI cost exceeds benefit:** Small/conservative models with zero verified detections (`G3 Gemma-2-2B` on Track 1 & 2: `−$1.80` standalone) or uncalibrated high-FP single models (`G4 Phi-3.5-mini` on Track 1: 10 FP = `−$751.80` NFV) destroy value unless bounded by a diverse quorum and contribution-gated rewards.
4. **Honest remaining misses:** Even Hybrid IMMUNE missed **7/12** risky cases on Track 2 Unseen Test (`T-02`, `T-03`, `T-08`, `T-10`, `T-11`, `T-18`, `T-19`), notably paraphrased scope overlap (`T-18`, `T-19`) where small 2B–3B models abstained under strict verbatim evidence verification, and `T-08`/`T-11` where conservative `ALLOW` votes tied `G1+G4`'s `STOP` votes (`2–2` → `NEEDS_REVIEW`).
5. **Phase 9 independent audit qualifications (see [INDEPENDENT-REVIEW.md](INDEPENDENT-REVIEW.md)):**
   - **Held-out prompt overlap:** Domain phrases used in `benchmark.mjs` role prompts (`"paperwork tomorrow"`, `"unsigned draft"`, `"cutover rolled back"`) also appear in Track 2 TEST prose. Track 2 TEST should therefore be described strictly as a **held-out synthetic evaluation under the published prompts**, not an unconditionally blind external dataset.
   - **Stronger post-hoc comparator sensitivity:** Adding two simple deterministic string checks (matching `proposedTx.issuer` against `registryNote` and scanning `amendment` for unsigned/blank signature phrases) catches `T-05, T-08, T-13, T-16` with `0` FP on these fixtures, demonstrating that both incremental AI wins (`T-05`, `T-16`) remain vulnerable to stronger rule engineering.
   - **Inconclusive payment delays:** Hybrid E (`mask 31`) left 3 legitimate Track 2 TEST payments `INCONCLUSIVE` (funds returned without paying vendor); penalizing those 3 delays at `$75` each yields `$64,983.03` Buyer NFV (`+$34,833.03` vs System B).
