# V12 unified payment vault

One Soroban instance holds one treasury's vendor mandates, escrow, guardian credentials, ballots and reward liabilities. A bill references a hash of private context. Model execution stays outside the contract. See the [entry points](../v12/src/lib.rs) and [risk calculation](../v12/src/risk.rs).

## A bill's lifecycle

1. **Configure.** The owner funds separate payment and reward balances and registers a vendor ID, recipient, nine positive initial samples, single-payment maximum and cumulative cap. The rolling window starts as a copy. Vendor IDs are immutable registrations. The owner can deactivate a vendor or pause the vault.
2. **Prepare.** Accounting should canonicalize the source bill, retain a stable reference and share the exact context with authorized reviewers. An adapter can call `check_risk` to avoid needless inference. The owner calls `queue` with the vendor ID, reference, payee, amount and context hash. It consumes the reference and moves the full amount from available funds to escrow. Cancelling an open bill returns the funds and leaves the reference consumed.
3. **Review.** Qualified guardians vote before the deadline. The vault counts one vote per address and order across both entry points. It stores each voter's current quality for any later premium. A submitter can carry several signatures but receives no extra votes.
4. **Settle.** Anyone may settle after the deadline. The vault reads the current vendor state and checks policy before considering the majority. A policy failure, pause or already-paid reference holds the bill. Otherwise expiry of the settlement grace period makes it inconclusive. A winning side must meet the configured quorum, strictly outnumber the other side and, if required, include at least two declared families. A tie, missing quorum or insufficient diversity pays nothing.
5. **Account.** Only PAID advances the window, increases spent, writes the paid receipt and transfers the configured token in the same invocation. A failed transfer rolls the invocation back. Other settlements return escrow to available funds. Two pending bills can independently pass a preview yet exceed the cap together. Settlement of the first changes the state evaluated for the second.

| State | Meaning | Next action |
|---|---|---|
| 0 OPEN | Funds escrowed | Vote, owner cancellation or timed settlement |
| 1 PAID | Transfer completed | Reconcile against the token event |
| 2 AI_STOPPED | STOP majority and policy passed | Bookkeeper may assess within one hour |
| 3 INCONCLUSIVE | No timely qualifying decision | Investigate, no payout |
| 4 REWARD_RESERVED | Premium locked | Veto, then claims or expiry accounting |
| 5 REWARD_VETOED | Reservation unwound | No claims |
| 6 CANCELLED | Owner ended an open order | No transfer |
| 7 POLICY_HELD | Deterministic veto | No success premium |

State 4 can persist after claims. Inspect amounts, deadlines and individual claim flags. Keep payment escrow separate from reserved premiums. The tracked liability for a funded standard token is `funds + escrow + pool + locked`. Direct unsolicited transfers can create a surplus outside this accounting.

## Risk and semantic review

For each nine-value window the fifth sorted value is m. The fifth sorted absolute deviation is MAD. An upward deviation d must exceed 25% of m **and** satisfy 6745d > 35000 MAD. Equality passes. With zero MAD only the 25% hurdle matters for a positive deviation. The contract checks both anchor and rolling windows, active status, recipient, positive amount, remaining budget and maximum. It uses widened arithmetic for the scaled comparison. The benchmark fixes the maximum at 500,000 stroops and budget at three anchor medians to reproduce V10. V12 accepts configured caps.

PO commitments, paraphrases, conflicting dates and pressure to bypass controls are off-chain signals. Arm C in the [benchmark](RESEARCH.md) short-circuits on the deterministic check. On chain, queueing can precede the final policy check. The decisive test runs again at settlement even if every voter approved.

## Admission and transport

The owner opens an epoch with a case commitment, answer commitment, count, per-class minima and deadline. An applicant authorizes a commitment binding its predictions, salt, model and family to the address, epoch and vault, and registers a ballot key. Owner or bookkeeper reveals the answer key. A matching opening on a later ledger than the applicant commitment permits grading. Passing grants a 14-day credential. Exam counts remain separate from adjudicated live outcomes.

- Direct `vote` uses Stellar address authorization and checks the bill reference.
- `submit_bundle` verifies individual Ed25519 signatures over a contract-defined XDR payload, including the order, reference, context, guardian, model, direction and nonce. The same vote routine checks eligibility, model, deadline and duplicate votes. A bad ballot aborts that invocation. A relayer should preflight the whole batch and provide a direct submission fallback before timeout. This is a batch of signatures, not a single aggregate signature.

## Disposition and maintenance

After a qualifying STOP the bookkeeper supplies deductions, evidence digest and optionally a prior paid order. The premium is the minimum of the percentage of net loss, configured cap and available pool. The owner may veto during review. A claim after review transfers a quality-weighted share to the recorded guardian. The owner can reclaim unclaimed amounts after expiry. The vault records these funds in `reclaimed` and releases the prior for reassessment only if no guardian received a payout. [Economics](ECONOMICS.md) covers integer rounding and scoring.

The instance and persistent records use TTL extension on access. Simulate transactions against the intended network to budget storage and restoration. Monitor dormant vendor, receipt, award and vote keys as well as the contract. Archive evidence separately and reconcile transfers against successful transaction results. TTL tracks ledger lifetime, while review deadlines use ledger timestamps.
