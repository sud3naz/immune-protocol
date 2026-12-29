# Where an invoice can stop

[V13 guide](../../V13.md) · [Contract](../../v13/src/lib.rs) · [Risk arithmetic](../../v13/src/risk.rs) · [SDK](../../live/src/thirteen.ts)

A supplier sends a new invoice number for work that may already be paid. The owner proposes a transfer. Guardians evaluate the underlying work. Soroban decides whether the vault can release the principal. Only payments routed through this vault get these protections.

| Boundary | Inputs and authority | Durable result |
|---|---|---|
| Company | Owner funds principal, premium and screening balances. Registers a payee, currency hash, single and cumulative limits, and nine positive samples per vendor. | Vendor anchor and rolling window start equal. The owner can deactivate a vendor, pause, revoke, replace the bookkeeper or propose a successor. The successor must accept. |
| Intake | Owner calls `queue` with a fresh reference, funded positive amount, payee, vendor, currency and context commitments. | `Seen` consumes the reference. Principal moves from funds to escrow. A cancelled or held bill still consumes its reference. |
| Review | Off-chain software minimizes the context, evaluates records and checks citations. Guardians sign individual findings. | Direct and relayed submissions share one vote per guardian and order. A vote snapshots eligibility, tier and quality. |
| Settlement | Anyone can call `settle` after the vote closes. The contract reads the current vendor and policy. | Every completed settlement releases escrow. Only PAID transfers tokens, increments spend, records Paid and advances the window. A failed transfer rolls back the invocation. |
| Accounting | Bookkeeper grades outcomes and can assess AI stops. Owner can veto reservations. | Two independent liabilities pay correct screening and assessed loss awards. [Claim rules](GUARDIAN-CONTRIBUTION.md) |

## Policy before votes

For each of the fixed and rolling nine samples, compute median m and median absolute deviation MAD. For positive excess d = amount − m, the high test requires **both** `4d > m` and `6745d > 35000 MAD`. Either sample set can block. The contract uses integer division for the first comparison and wide products for the second.

After order 0, the oldest 104,000 sample leaves and 90,000 enters. Order 1's 124,500 is below the anchor threshold of 125,000 but above the rolling threshold of 123,750. With MAD 2,000 it also clears the deviation test. Both models approved. The [receipt](TESTNET-EVIDENCE.md) shows a policy hold.

## Settlement order

Start OPEN (0). Owner cancellation while open returns principal and sets CANCELLED (6). Otherwise evaluate the following rows in order. The trial required a quorum of two with distinct declared families on the winning ALLOW or STOP side.

| First matching condition | Result |
|---|---|
| Inactive vendor, different payee or currency, invalid amount, single or remaining budget exceeded, outlier, pause or previously paid reference | POLICY_HELD (7) |
| Time since close reaches the settlement grace period | INCONCLUSIVE (3) |
| STOP reaches quorum, beats ALLOW and satisfies configured diversity | AI_STOPPED (2) |
| REVIEW reaches quorum, or STOP plus REVIEW reaches quorum and beats ALLOW | NEEDS_REVIEW (8) |
| ALLOW reaches quorum, beats STOP and satisfies configured diversity | PAID (1) |
| Anything else | INCONCLUSIVE (3) |

REVIEW can block release without a premium. ABSTAIN contributes no quorum. A nonpayment returns principal to available funds. A corrected payment needs a new order and reference. Assessment changes state 2 to REWARD_RESERVED (4). Veto changes 4 to REWARD_VETOED (5) without approving the invoice. Inspect paid and reclaimed amounts to interpret state 4 after claims.

## Three different decision paths

- The [lab](../../live/v13/lab.mjs) runs accounting baseline D and compares specialist policies. PO reconciliation, legal entity matching and the coalition analysis are off-chain experiments.
- The [playground](../../live/v13/playground.mjs) asks two local chat models a narrower duplicate question. It measures Nomic similarity separately. Neither Nomic nor the trained classifier casts a third ballot.
- The contract enforces the vendor controls above and validates ballots. It cannot inspect invoices, reproduce D, infer paraphrases or calculate Shapley values. The [trust model](PRIVACY-AND-TRUST.md) explains who supplies these facts.

Persistent reads and writes extend storage lifetime at a 17,280-ledger threshold toward 518,400 ledgers. Track expiry and maintain restoration procedures for dormant records. Inspect [Rust tests](../../v13/src/tests.rs) and [SDK tests](../../live/tests/thirteen.test.mjs) alongside the trial. A single transaction history exercises only one configuration.
