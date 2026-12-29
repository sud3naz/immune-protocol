# IMMUNE V13 — Automatic 3% Contribution-Based Reward Mechanism (Phase 7)

> **Contract:** [v13_val/src/lib.rs](../../v13_val/src/lib.rs) (`GuardiansV13Val`, 54 Rust tests + 3 WASM tests, `immune_v13_val.wasm` = `64,887` B, SHA-256 `dbdddc6c5eadc02b3410dbe199e08d16f206faf221ac5cc64492f4949c3a842f`)  
> **Contribution Engine:** [live/v13-val/contribution.mjs](../../live/v13-val/contribution.mjs) (18/18 unit tests passing)

## 1. What Changed from Manual 60/40 to Automatic Contribution Rewards

In original V13, the bookkeeper manually supplied `6000/4000` bps weights (or omitted weights to fall back to historical quality), had no on-chain commitment to reproducible contribution math, lacked an explicit advanced-baseline block flag, and allowed conflicting `was_fraud` labels across guardians on the same order.

`GuardiansV13Val` + `contribution.mjs` replaces manual ratios with a **fully deterministic, replay-verifiable automatic pipeline**:

1. **Advanced Baseline Gate (`queue()` + `settle()`):** Owner commits `baseline_blocked: bool` and `baseline_hash: BytesN<32>` before ballots exist. If on-chain risk OR `baseline_blocked` triggers, `settle()` marks `POLICY_HELD (7)` and `assess()` panics — **zero AI 3% bounty can ever be reserved when deterministic rules already caught the payment.**
2. **Single Authoritative Adjudication (`adjudicate()` + `record_outcome()`):** One immutable `adjudicated_fraud: Option<bool>` per order prevents contradictory fraud labels across guardians. `assess()` and `claim()` strictly require `adjudicated_fraud == Some(true)`.
3. **Mandatory Normalized Contribution Weights (`assess()`):** Quality fallback is removed. `assess()` requires non-empty sparse `ContributionWeight` entries (only counted `STOP` voters, `1..=10_000`, no duplicates) summing to **exactly `10,000` bps**, plus nonzero `contribution_hash: BytesN<32>` and nonzero `loss_id: BytesN<32>`.
4. **Auditable Zero-Reward Path (`record_no_reward()`):** When incremental AI prevention or net buyer value is `≤ 0`, no reservation is created and `record_no_reward(id, contribution_hash)` commits the zero-reward calculation digest on-chain, blocking any subsequent `assess()`.
5. **Duplicate-Loss Prevention (`Key::Loss` + `Key::Award`):** Both the stable economic `loss_id` and any paid `prior_id` are reserved atomically at `assess()`, finalized on first successful `claim()`, and released only on `veto()` or completely unclaimed `reclaim_expired()`.

---

## 2. Exact Mathematical Formula

For an adjudicated fraud order `o` with `N` enrolled guardians (`N = 5`, `2^5 = 32` coalitions):

$$\text{Eligible Incremental Loss } A = \max\big(0,\; P(N) - P(\varnothing)\big)$$

$$R_0 = \min\left(\left\lfloor \frac{300 \cdot A}{10000} \right\rfloor,\; \text{rewardCap},\; \text{freePool}\right)$$

**Eight mandatory gates before `R_0 > 0`:**
1. `outcome(N) == AI_STOPPED`
2. `adjudicatedFraud == true`
3. `!policyBlocked && !advancedBaselineBlocked`
4. `A > 0` (verified evidence-component sufficiency satisfied)
5. `v(N) > 0` (positive pre-premium incremental buyer value)
6. `R_0 > 0` (pool funded & above zero)
7. `v(N) - R_0 > 0` (buyer strictly better off *after* paying the 3% premium)
8. `Σ s_i > 0` (at least one eligible counted STOP voter with verified relevant evidence and strictly positive Shapley net and prevented-loss numerators)

**Hamilton Largest-Remainder Apportionment:**
For each guardian `i`, score `s_i = max(0, Φ_i)` if eligible else `0`, where `Φ_i = n! · φ_i(v)` is the exact `BigInt` Shapley net-value numerator. Integer weights `bps_i = floor(10000 · s_i / Σ s)` receive largest-remainder `+1` increments (tie-broken deterministically by ASCII-ascending Stellar address) until `Σ bps_i == 10,000`. On-chain payout is `floor(R_0 · bps_i / 10000)`, leaving fractional dust reclaimable after expiry.

---

## 3. Answers to All Eight Phase 7 Design Questions

| Question | Implemented Rule |
|---|---|
| **1. Deterministic rules already caught it?** | `P(N) − P(∅) = 0`, `baseline_blocked = true` → `POLICY_HELD`, `0` bounty (`record_no_reward`). Earned screening credits remain separate. |
| **2. Multiple models detect the same loss?** | Split proportionally by positive evidence-aware exact `BigInt` Shapley values; identical interchangeable providers receive equal shares. |
| **3. Guardian has zero contribution?** | `score = 0`, `bps = 0`, omitted from sparse on-chain `weights`; `claim()` reverts on-chain (`assert!(vote.contrib_weight > 0)`). |
| **4. Guardian produces false positives?** | Common `adjudicated_fraud = false` increments `guardian.fp`, lowers on-chain quality, triggers `<70%` specificity disqualification after ≥4 negatives, and records negative FP cost attribution. |
| **5. Unique indispensable evidence?** | Encoded directly into `sufficientEvidenceSets` of the loss component — the unique provider becomes pivotal in more coalitions and automatically receives a larger Shapley share without arbitrary hardcoded bonuses. |
| **6. Guardian rescues a legitimate payment?** | Credited with positive FP-rescue Shapley value (reputation & screening credits preserved); never receives fraud bounty because no fraud occurred. |
| **7. Negative contributions?** | Preserved transparently as signed negative integers in the committed manifest; clamped to `0` for payout (no automatic debt/slashing). |
| **8. Same economic loss submitted twice?** | Dual lock via `Key::Loss(loss_id)` (mandatory) + `Key::Award(prior.reference)` (when prior supplied), finalized on first claim. |

---

## 4. Trust Assumptions of Off-Chain Contribution Computation

- **What `contribution_hash` proves:** Any auditor with the canonical JSON manifest (`IMMUNE13_CONTRIBUTION_V1`) can run `verifyContributionManifest(manifest, onChainContributionHash)` to mathematically reproduce all 32 coalition masks, exact Shapley numerators, Hamilton `bps` vector, and expected claims byte-for-byte.
- **What remains trusted off-chain:** Soroban does not execute the 32-mask Shapley loop on-chain; the contract trusts the authorized `book` address to submit honest adjudication (`adjudicate`), deductions, `loss_id`, and the matching `weights`/`contribution_hash`, and trusts `owner` for `baseline_blocked`/`baseline_hash`. Tampering with the math is immediately detected by independent offline/online replay against archived ballots and XDR.

---

## 5. Live Stellar Testnet Verification Summary (`CDH5OWWS...`)

Executed end-to-end across 114 live Stellar Testnet transactions (verified offline and against live RPC via `node v13-val/testnet-audit.mjs`):
- **Order 5 (`AI_STOPPED`, 50% milestone = `5,000,000` stroops → 3% = `150,000` stroops):** Automatically computed `G2 = 5,000 bps` (`75,000` stroops, [`ad9ced81`](https://stellar.expert/explorer/testnet/tx/ad9ced817210167fbce88a89d1ab4804241cb1ad53aba4a631d0a4f7e269d42a)) and `G5 = 5,000 bps` (`75,000` stroops, [`f13661e6`](https://stellar.expert/explorer/testnet/tx/f13661e60ef445a8c7991a888f9407164c95a52fce89dd23a5882480c5f5bd7a)); `contribution_hash = 7d8d077b839121632c6bf7cf567a1b729c958ef7f41558128bca94392587cbd4`. Zero-weight `G1` claim reverted on-chain (`HostError: InvalidAction`).
- **Order 6 (`AI_STOPPED`, full `10,000,000` stroops → 3% = `300,000` stroops):** Automatically computed `G2 = 3,333 bps` (`99,990` stroops, [`cea61e09`](https://stellar.expert/explorer/testnet/tx/cea61e090279cdbb5a4888bddb4a0019867a0f4e224e9cb47c1e90761e580bd1)), `G4 = 3,334 bps` (`100,020` stroops, [`715e5217`](https://stellar.expert/explorer/testnet/tx/715e5217eb2e2b9715195407c059279069c79b271fb31ac06b4cbee65e9a334a)), `G5 = 3,333 bps` (`99,990` stroops, [`7409feaa`](https://stellar.expert/explorer/testnet/tx/7409feaa9b0af43c84fa7c3c54e136fd45b472a1999ad33572cc0a208614461b)); `contribution_hash = cad5acfd4dfac1313cebf10a41b30d8b686aec9aa76244106cfa839c2b67684e`.
- **Deterministic Block (Order 3, `POLICY_HELD`):** Committed `record_no_reward` ([`7a2fb88f`](https://stellar.expert/explorer/testnet/tx/7a2fb88f4e66517e3c4d53727e658858ff0442d08047aab7d9816cf185f6bfb3)) with `0` bounty.
- **Total automatically transferred to Guardians:** **`450,000` stroops** in 3% bounties + **`9,500` stroops** in batched screening credits = **`459,500` stroops** (`0` rounding dust; exact six-pool balance conservation).
