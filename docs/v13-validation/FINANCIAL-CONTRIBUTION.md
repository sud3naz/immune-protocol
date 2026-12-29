# IMMUNE V13 — Real Marginal Financial Contribution Analysis (Phase 6)

> **Engine:** [contribution.mjs](../../live/v13-val/contribution.mjs) (pure BigInt, 18/18 unit tests passing in [v13-val-contribution.test.mjs](../../live/tests/v13-val-contribution.test.mjs)) · **Data:** [results-benchmark.json](../../live/v13-val/results-benchmark.json)

## 1. Methodology: Exact 32-Subset Coalition Replay

Using the frozen recorded decisions of all 5 real local Guardians (`G1`–`G5`) without rerunning models, we evaluate **every single one of the `2^5 = 32` coalitions** (`masks 0..31`) under exact Soroban `GuardiansV13Val::settle()` rules (`min_quorum = 2`, `require_diversity = true`, `mask = 0` = Strong Deterministic Rules B standalone).

For each order and across the full dataset, we compute all six required attribution metrics in exact `BigInt` micro-USD (denominator `5! = 120`, runtime-checked for Shapley efficiency `Σ φ_i = v(N) − v(∅)`):

1. **Leave-One-Out (LOO):** `v(N) − v(N \ {i})`
2. **Exact Shapley Value:** weighted marginal financial value across all 16 subsets excluding guardian `i` (integer weights `24, 6, 4, 6, 24` over `120`)
3. **Unique Detection Contribution:** verified loss components whose required evidence survives ONLY when guardian `i` is present
4. **Marginal Financial Value:** min/max/mean/pivotal count of `v(S ∪ {i}) − v(S)`
5. **False Positive Cost Attribution:** exact Shapley applied to the false-positive cost game (penalizes causal false blocks, **credits guardians that rescue legitimate payments from false holds!**)
6. **Redundancy-Adjusted Contribution:** splits each verified loss component once across minimal sufficient evidence providers

---

## 2. Track 2 Unseen Held-Out Test — Per-Guardian Contribution Table (24 Cases)

| Guardian | Model Family | Ek Tespit (vs B) | Benzersiz Tespit | Önlenebilir Ek Kayıp (Shapley) | Yanlış Alarm Maliyeti (Shapley) | Inference Maliyeti | Net Katkı (Shapley) | LOO Net Katkı | Redundancy-Adj. | Otomatik %3 Ödül | Ödül Payı |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **G1 · Payment** | `Qwen2.5-3B` | 4 | 0 ($0) | **+$27,987.50** | +$22.50 | $0.48 | **+$27,959.55** | +$16,898.32 | $42,712.50 | **$397.88** | **36.69%** |
| **G2 · Behavioral** | `Llama-3.2-3B` | 1 | 1 ($11,400) | −$9,912.50 | **−$15.00** (rescue) | $0.48 | −$9,896.70 | −$58,901.68 | $16,212.50 | **$144.38** | **13.31%** |
| **G3 · Document** | `Gemma-2-2B` | 0 | 0 ($0) | $0.00 | **−$15.00** (rescue) | $0.48 | **+$15.80** | −$1.68 | $0.00 | **$0.00** | **0.00%** |
| **G4 · Transaction** | `Phi-3.5-mini` | **6** | **2 ($18,500)** | **+$27,987.50** | +$22.50 | $0.48 | **+$27,959.55** | +$16,898.32 | **$61,212.50** | **$397.88** | **36.69%** |
| **G5 · Indep. Reviewer** | `Granite-3.1-2B` | 1 | 0 ($0) | −$9,912.50 | **−$15.00** (rescue) | $0.48 | −$9,896.70 | −$58,901.68 | $4,812.50 | **$144.38** | **13.31%** |
| **Total** | **5 families** | — | 3 ($29,900) | **+$36,150.00** | **$0.00** | **$2.40** | **+$36,141.48** *(exact)* | — | $124,950.00 | **$1,084.50** *(exact)* | **100.00%** |

> *Why can `G2` and `G5` have negative portfolio-wide Shapley (`−$9,896.70`) while still earning `$144.38` (`13.31%`) in per-order automatic rewards?*
> Because reward attribution is computed **per adjudicated fraud order**: on `T-05` (`$19,250`, 4-way STOP by `G1, G2, G4, G5`), all four positive contributors shared the `$577.50` 3% pool equally (`2,500 bps = $144.38` each); on `T-16` (`$16,900`, 2-way STOP by `G1, G4`), only `G1` and `G4` received `5,000 bps = $253.50` each (`G2, G3, G5` received `$0`). Meanwhile, on `T-08` (`$31,600`) and `T-11` (`$27,300`), `G2` and `G5` voted `ALLOW` while `G1` and `G4` voted `STOP`, preventing autonomous `AI_STOPPED` (causing their negative portfolio-wide Shapley!). Notice also how `G3 (Gemma-2-2B)` had **positive FP-rescue Shapley (`−$15.00` FP cost → `+$15.80` net value)** by preventing `G1+G4` false holds on `T-06`/`T-09`, yet rightly received **`$0.00` (`0%`) fraud bounty** because it never detected a single fraud!

---

## 3. Track 1 Historical Stellar Checkpoints — Per-Guardian Contribution Table (24 Cases)

Because Strong Deterministic Rules (`B`) already blocked all 3 Category-B checkpoints (`$42,179`), **no Guardian generated positive incremental vault prevention**:

| Guardian | Ek Tespit (vs B) | Shapley Önlenen Kayıp | Shapley Net Katkı | LOO Net Katkı | Otomatik %3 Ödül | Ödül Payı |
|---|---:|---:|---:|---:|---:|---:|
| G1 · Qwen2.5-3B | 0 | $0.00 | −$1.70 | −$1.68 | **$0.00** | 0% |
| G2 · Llama-3.2-3B | 0 | $0.00 | −$1.70 | −$1.68 | **$0.00** | 0% |
| G3 · Gemma-2-2B | 0 | $0.00 | −$1.70 | −$1.68 | **$0.00** | 0% |
| G4 · Phi-3.5-mini | 0 | $0.00 | −$1.70 | −$1.68 | **$0.00** | 0% |
| G5 · Granite-3.1-2B | 0 | $0.00 | −$1.70 | −$1.68 | **$0.00** | 0% |
| **Exact Sum** | **0** | **$0.00** | **−$8.52** *(−$1.704 × 5)* | — | **$0.00** | **0%** |

---

## 4. Crucial 32-Subset Finding: Adding a New Guardian Can Reduce Total Financial Value!

Evaluating all 32 subsets (`masks 0..31`) on Track 2 Unseen Test revealed an extraordinary empirical validation of Phase 6 Scenario #8:

| Coalition (Subset of 5) | Mask | TP | FP | Legit `INCONCLUSIVE` | Enforceable Prevented Loss | Published JSON NFV (always-charge) | Consistent B-Gated NFV | Insight |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| **`B + G1 + G2 + G3 + G4` (4 Guardians)** | `15` | **7** | **0** | **7** | **$125,200** | $122,341.66 | **$122,342.50** | Highest gross NFV, but leaves 7 legit payments `INCONCLUSIVE` |
| **`B + G1 + G3 + G4 + G5` (4 Guardians)** | `29` | **7** | **0** | **5** | **$125,200** | $122,341.66 | **$122,342.50** | Identical gross NFV, 5 legit payments `INCONCLUSIVE` |
| `B + G1 + G4` (2 high-recall Guardians) | `9` | 7 | 2 | 4 | $125,200 | $122,170.02 | $122,170.38 | Catches all 4, suffers 2 false holds (`T-06`, `T-09`) |
| `B + All 5 Guardians (G1..G5)` | `31` | 5 | 0 | **3** | $66,300 | $65,206.98 | **$65,208.03** | Adding BOTH conservative `G2` + `G5` flips `T-08`/`T-11` to `2–2` ties, dropping B-gated NFV by **`−$57,134.47`** (but reducing legit `INCONCLUSIVE` to 3) |
| `B only` (0 Guardians) | `0` | 3 | 0 | 0 | $30,150 | $30,150.00 | $30,150.00 | Baseline deterministic rules |
| `B + G1 + G3` / `B + G2 + G3` / `B + G3 + G4` | `5,6,12` | 3 | 0 | — | $30,150 | $30,146.52 | $30,146.94 | Pairing with silent `G3` adds zero detections, only cost |

**Important Phase 9 audit disclosures:**
1. **Cost-convention alignment:** In `results-benchmark.json`, `coalitionSummary` charged inference/screening on all 24 cases (`mask 31 = $65,206.98`), while `systems.E` charged inference/screening only on the 21 cases passing System B (`$65,208.03`). Both conventions are shown side-by-side above; under both, 4-Guardian masks `15`/`29` outperform the 5-Guardian committee (`mask 31`) by `$57,134.47` (B-gated).
2. **Inconclusive payment delay sensitivity:** In the base model, legitimate `INCONCLUSIVE` orders incur `$0` FP cost because no false `AI_STOPPED` occurs, yet Soroban returns funds to the vault instead of paying the supplier. If each delayed legitimate `INCONCLUSIVE` payment is penalized at `$75`, Mask 31 drops by `$225` (to `$64,983.03`, still `+$34,833.03` above B), Mask 29 drops by `$375` (to `$121,967.50`), and Mask 15 drops by `$525` (to `$121,817.50`).

**Takeaway:** Adding a new AI model to a committee does **not** automatically increase financial value — adding a model that overlaps with existing conservative `ALLOW` voters can flip `2–1` valid stops into `2–2` ties and destroy `+$57k` in prevented loss. Conversely, adding a conservative model (`G2` or `G5` + `G3`) to high-recall `G1 + G4` eliminated both false holds (`2 FP → 0 FP`) and lifted Buyer NFV to **`$122,341.66`**.

---

## 5. Verification of All 9 Phase 6 Edge Cases

All 9 Phase 6 edge cases are both unit-tested in [v13-val-contribution.test.mjs](../../live/tests/v13-val-contribution.test.mjs) (18/18 passing, including exhaustive 120-permutation verification) and observed in real model data:
1. **Unique indispensable evidence** → elevated exact Shapley share (`test #1` & `G4`/`G2` unique detections).
2. **All Guardians find the same problem** → symmetric split (`2,500 bps` each on `T-05`).
3. **Redundant same-family voter** → reduced marginal share vs diverse/unique voter (`1,667 / 1,667 / 6,666 / 0 / 0` fixture).
4. **False positive Guardian** → negative FP attribution, `0` bounty (`T-06`/`T-09`).
5. **Zero-contribution Guardian** → `0 bps`, omitted from sparse on-chain weights (`G3` on all 48 cases).
6. **High-value rare vs frequent low-value** → reward tracks dollar prevented loss, not vote count.
7. **Rescuing a legitimate payment** → positive FP-rescue Shapley (`G2, G3, G5` on `T-06`/`T-09`), zero fraud bounty.
8. **Value-destroying newcomer** → negative incremental Shapley exposed (`mask 15 → mask 31`).
9. **Deterministic rules already catch the loss** → `eligibleIncrementalLoss = 0`, `rewardPool = 0`, all `0 bps` (Track 1 all 24 cases & Track 2 `T-13, T-21, T-24`).
