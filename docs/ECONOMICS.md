# Who pays to screen a bill?

## Measured V11 Stellar Testnet costs

On 28 December 2026, both the offline audit and the live RPC audit passed for the [trial](../live/site/trial11.json) and [sponsored trial](../live/site/sponsored11.json). The [audit](../live/v11/audit.mjs) checks the deployed WASM in live mode and matches charged fees to transaction results. From a built `live/` directory run `node v11/audit.mjs` and `node v11/audit.mjs --offline`. The [archive](../live/site/archive11.json) enables consistency checks after RPC history expires. Archived metadata alone cannot prove inclusion.

Each cell shows transaction count × fee, or the individual fees when they differ. All units are **test stroops**. These runs exclude deployment, initial funding, inference and operator time.

| Operation | Trial, orders 0 and 1 | Sponsored, orders 2 and 3 |
|---|---:|---:|
| Begin exam | 4 × 102,273 | 102,838 |
| Seal | 4 × 9,119 | 9,243 |
| Grade | 3 × 10,409 + 10,408 | 10,531 |
| Queue first | 102,550 | 102,996 |
| Vote first | 3 × 41,830 | 2 × 42,096 |
| Settle paid | 30,265 | 30,352 |
| Queue second | 102,550 | 103,443 |
| Vote second | 3 × 41,830 | 2 × 42,262 |
| Settle stopped | 4,871 | 4,871 |
| Assessment | 33,046 | 33,280 |
| Claims | 3 × 11,095 | 2 × 11,195 |
| **Total charged** | **26 tx · 1,044,750** | **14 tx · 588,660** |
| First payment / second held | 400,000 / 400,000 | 800,000 / 800,000 |
| Premiums paid | 3 × 4,000 | 2 × 12,000 |
| All fees / premiums | 87.06× | 24.53× |

Trial Qwen paid 121,801 for qualification and 83,660 for votes. A third party submitted the claim. Net reward after Qwen's fees was **−201,461**. In the second run one credential was reused. The fee-bump sponsor paid 122,612 for one qualification, 168,716 for four votes and 22,390 for two claims. **313,718 / 24,000 = 13.07×** covers those nine transactions only. The other five cost 274,942. Each sponsored guardian gained 12,000. Sponsorship shifted the expense to another account.

## Sensitivity to payment value and participation

The following USD scenario is illustrative. It does not convert test XLM to dollars. Let p = 0.001 be the probability a screened payment yields an eligible confirmed loss. Assume perfect detection, full value at risk, enough bounty funding, no veto, equally weighted correct voters and a premium of min(3% × value, $1,000). Expected gross **dollars per participating guardian per screened payment** with N reviewers all participating are p × premium / N.

| N | $1k | $10k | $100k | $1M |
|---:|---:|---:|---:|---:|
| 10 | 0.003 | 0.03 | 0.10 | 0.10 |
| 100 | 0.0003 | 0.003 | 0.01 | 0.01 |
| 1,000 | 0.00003 | 0.0003 | 0.001 | 0.001 |
| 10,000 | 0.000003 | 0.00003 | 0.0001 | 0.0001 |

At a hypothetical $0.04 variable cost per review, even ten reviewers lose money screening $10k payments on a pure bounty. Multiply revenue by actual detection and confirmation probabilities if p instead represents raw fraud prevalence. At lower prevalence the bounty falls proportionately while review costs recur.

### Five seats and a subscription

As a proposed operating model, rotate five seats per payment and collect their signatures in one bundle. At $0.04 per reviewer plus $0.05 shared processing, variable cost is $0.25. A $300 subscription covering 1,000 fully used screens supplies $0.30 each, leaving $0.05 before fixed costs. The bounded success premium is separately funded. At $10k the expected upside is $0.30 across all seats or $0.06 per selected reviewer. An eligible operator has a 5/N chance of selection under uniform rotation. Its expected bounty across all invoices is unchanged, but only selected operators incur inference cost. This requires credible selection, timely responses and enough volume. Five seats, a subscription and these prices are economic assumptions. The contract supports bundles and does not guarantee rotation or savings. Benchmark simulation and charged fees before quoting a price.

For the buyer, at $10k with 0.1% prevalence, 90% recall, 0.5% false-positive rate and full avoidability, expected benefit is $9 per bill. Subtract $0.30 screening, $0.27 expected premium and 0.999 × 0.005 × $25 = $0.124875 for false holds. That leaves about $8.31 before integration and incident costs. A lower avoidable fraction changes the result. The [benchmark](RESEARCH.md) uses 15 minutes at $60/hour plus $10 delay per false hold. Its balanced mix cannot estimate real prevalence or ROI.

## Incentives against always voting STOP

V12 tracks adjudicated votes separately from exam scores. With integer division, r = floor(10,000 × (TP + 1)/(TP + FN + 2)) and s = floor(10,000 × (TN + 1)/(TN + FP + 2)). Quality in basis points is max(100, floor(2rs / max(1, r + s))). A new voter starts at 5,000. Four false positives and no other outcomes give r = 5,000, s = 1,666 and quality = 2,499. Eligibility also requires s ≥ 7,000 once at least four legitimate outcomes have been graded. An always-STOP exam fails whenever the epoch requires any true negatives.

A winning STOP vote gets at most floor(reserved premium × its snapshotted quality / sum of STOP qualities), once, after assessment and the veto period. Majority is by headcount. A policy hold earns zero. These incentives depend on recording false holds and misses as well as successful claims. Selective grading, collusion and fresh identities weaken them. See [trust model](TRUST-MODEL.md).
