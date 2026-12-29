# Would a finance team buy this?

[V13 guide](../../V13.md) · [Evaluation](AI-BENCHMARK.md) · [Pricing and observations](../../live/site/benchmark13.json) · [Implementation](../../live/v13/lab.mjs)

Start with invoices that already passed competent accounting controls. A duplicate under a new reference can still look normal. The buyer cares about the **unrecoverable excess** that would have left the company, less the cost of investigating and delaying good payments.

## Evidence that the problem exists

- GAO documented [repeat billings with changed invoice numbers](https://www.gao.gov/assets/afmd-85-72.pdf#page=6) and [overpayments after missed progress-payment deductions](https://www.gao.gov/assets/nsiad-94-106.pdf#page=6). Recoveries matter. Returning an overpayment reduces the permanent loss attributable to the original mistake.
- In [ACFE's 2024 Report to the Nations, figure 5](https://www.acfe.com/acfe-insights-blog/-/media/129d5267e77747359e22523c7e89c327.ashx#page=13), billing schemes appeared in 22% of investigated occupational fraud cases with a $100,000 median loss. The denominator is investigated cases. A treasury cannot apply this percentage to its invoices.
- [FBI IC3's 2025 report, pages 25–26](https://www.ic3.gov/AnnualReport/Reports/2025_IC3Report.pdf#page=25) lists business email compromise losses of $2.77 billion in 2024 and $3.05 billion in 2025. Dividing $3,046,598,558 by 24,768 complaints gives roughly $123,000 per complaint in 2025. These figures span many kinds of transfers. M2 missed every positive BEC case in this test.

None of these studies supplies IMMUNE's prevalence, pricing or recovery assumptions.

## A worked purchase decision

Net financial value (NFV) is measured in **scenario USD per invoice passing D**. D's existing cost is sunk. Of 200 test passes, 40 contain priced avoidable loss. The simulator reweights conditional means for the loss and zero-loss groups by p and 1 − p. Set p to 0.1% for this example. The dataset's enrichment is deliberate. A ledger unit in the lab represents 0.20 units of invoice currency, with €1 valued at $1.10. Testnet stroops never enter this calculation.

| Per D pass | M2 | M3 | V13 committee |
|---|---:|---:|---:|
| Expected avoided loss | +$9.6495 | +$9.6495 | +$9.6495 |
| Review and delay | −$1.5722 | −$1.7283 | −$1.7283 |
| Screening charge | −$0.3000 | −$0.3000 | −$0.3000 |
| Success premium | −$0.2895 | −$0.2895 | −$0.2895 |
| **Buyer NFV** | **+$7.49** | **+$7.33** | **+$7.33** |
| Buyer 95% interval | $4.37–$10.60 | $4.16–$10.48 | $4.16–$10.48 |
| **System NFV** | **+$7.99** | **+$7.79** | **+$7.79** |

Each intervention costs $15, with another $10 for false holds. Screening costs $0.30 per screened pass, including routing. The simulation assumes all flagged avoidable losses are prevented and charges 3% uncapped. The [contract](GUARDIAN-CONTRIBUTION.md) instead caps awards by policy and available funds. System NFV excludes payments between participants and deducts $0.05 shared resources plus $0.04 per modeled component used. These are hypothetical variable costs. Integration, compliance, support and capital costs remain unpriced.

The 95% intervals use 1,000 paired resamples of 16 test vendors with replacement, seed 131313. They condition on trained models, routing and prices. They do not cover prevalence uncertainty, correlated templates, mislabeling or shifts in buyer behavior.

## When the case breaks

At fixed review load, if only fraction r of M2's modeled loss is actually avoided and the premium scales with avoidance, buyer NFV becomes `0.97 × 9.649478 × r − 1.5721875 − 0.30`. Break-even is about **20%** realization before fixed costs. At zero realization even perfect collection of screening fees would leave the buyer worse off. M2 also bundles a deterministic advance check. A buyer should try that inexpensive change first and compare against an improved D.

A Testnet hold confirms the payment path stopped. To count savings in a pilot, freeze the incumbent decision before showing the alert, reconcile all payment rails, have a separate reviewer confirm the obligation, then subtract credits, recoveries and amounts still owed. Deduplicate repeated alerts against the same loss. Sample released invoices for misses. Charge actual analyst minutes, supplier delays, sponsor fees, compute, premiums and integration. Compare against both the incumbent and its strongest single specialist on unseen vendors.

**Decision today.** Run a shadow pilot. Do not promise savings, guardian income or a network premium. Promote a policy only if the buyer's measured incremental value remains positive under conservative recovery and review costs, with acceptable false holds.
