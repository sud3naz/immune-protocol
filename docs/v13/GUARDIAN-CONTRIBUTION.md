# What a guardian earns

[V13 guide](../../V13.md) · [Contract](../../v13/src/lib.rs) · [Coalitions and scaling](../../live/site/contribution13.json) · [Receipts](TESTNET-EVIDENCE.md)

The vault pays from two company-funded accounts. One covers correct reviews even on ordinary payments. The other covers only assessed AI stops. Neither pays a model simply for existing.

## From exam to a counted vote

1. The owner opens an epoch with committed answers, a case root and separate positive and negative thresholds. Guardians commit salted answers bound to the contract, account, epoch, model, family and specialty before reveal. Grading checks the opening and requires a later ledger than commitment.
2. A pass gives a 14-day credential. A failed attempt is consumed without replacing a previous credential. Renewals retain history. The trial used four cases and `shadow_min_correct=0`, so both passed directly to active duty. It did **not** demonstrate live probation.
3. With probation enabled, shadow decisions cannot change quorum. Promotion requires enough correct decisions, at least one true negative and at least 70% empirical specificity. Eligibility separately checks expiry through the deadline and blocks smoothed specificity below 70% after at least four negatives. Revocation prevents new votes. Later promotion cannot change a recorded vote.
4. Live performance tracks STOP versus other graded decisions. REVIEW is a non-STOP for counters but earns no correctness credit. ABSTAIN is marked graded and skipped. Quality uses the harmonic mean of smoothed sensitivity and specificity, floored at 100 basis points. Each rate adds one hit and one miss before computing basis points. Confidence does not multiply votes.

## Two payment paths

**Screening.** The bookkeeper calls `record_outcome` per voter on a closed, uncancelled order. A successful award claim also grades a previously ungraded STOP as positive. A correct ALLOW on a legitimate invoice or STOP on fraud earns the configured fee if available. The contract moves it from screening pool to locked credit once. `claim_screening` sends all accrued credit to that guardian. A depleted pool can leave a correct vote unpaid.

**Award.** Within one hour of AI_STOPPED the bookkeeper supplies deductions, evidence digest, optional paid prior and optional weights. The reservation is the least of the integer rate on net loss, reward cap and free premium pool. A supplied prior must be an earlier distinct paid reference settled by queue time, with no outstanding or finalized award against it. Semantic identity and deductions remain accounting judgments.

The owner may veto before the review deadline. Otherwise anyone can trigger a claim to an eligible recorded STOP voter through the claim deadline. Default shares use snapshot quality. Custom weights must be positive and unique per included counted STOP voter. Shares use the actual weight sum, with integer rounding. Omitted voters get zero in a custom allocation. The first successful payment finalizes the prior lock. After expiry the owner can recover unclaimed funds, releasing the prior only if nobody was paid.

| Trial component in stroops | Guardian A | Guardian B |
|---|---:|---:|
| Orders 0 and 3, two correct ALLOWs each | 1,000 | 1,000 |
| Order 4, correct STOP graded at claim | 500 | 500 |
| Order 4, 2,700 premium at 6,000 / 4,000 weights | 1,620 | 1,080 |
| Balance change after qualification | **3,120** | **2,580** |

Order 2's veto freed the prior for order 4. The bookkeeper chose the 60/40 split to exercise unequal claims. No calculation established that Qwen contributed more than Llama. Both signed the same decisions.

## Measuring marginal value offline

For each specialist, average the change in coalition value when that specialist joins, across all possible arrival orders. The [lab](../../live/v13/lab.mjs) evaluates all 16 subsets of four players with D mandatory and dispatch fixed. At 0.1% residual prevalence the exact Shapley allocation, rounded here, is in USD per D pass.

| Player | Buyer NFV | Added true positives | Added false positives |
|---|---:|---:|---:|
| M2 | +3.819 | 15 | 5 |
| M3 | +3.663 | 15 | 6 |
| M4 | −0.075 | 0 | 0 |
| M5 | −0.075 | 0 | 0 |

The unrounded values sum to the coalition's +$7.33. M2 and M3 share overlapping detections. The language models added no verified detections and carry part of the screening cost. Negative attribution is an evaluation result. The contract accepts only positive custom weights and implements no automatic penalties.

| Offline policy | TP | FP | Buyer NFV at 0.1% |
|---|---:|---:|---:|
| One training-fold tree | 124 | 8 | +$5.36 |
| Three similar trees | 121 | 6 | +$4.47 |
| M2, M3 and M4 | 130 | 11 | +$7.33 |
| Add M5 | 130 | 11 | +$7.33 |
| Split M3 into two votes, hold on either | 135 | 49 | +$0.93 |

These policies change both membership and decision rules. They do not isolate the causal effect of headcount. Before adding a seat, measure unique verified recoveries, correlated errors, review load, compute and delivery cost against the best existing policy. Audit proposed weights and labels independently before using them for compensation.
