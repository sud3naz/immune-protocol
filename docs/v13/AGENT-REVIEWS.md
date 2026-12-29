# Independent Challenger · Decision record

[V13 guide](../../V13.md) · [Snapshot](state.json) · [V12 evaluation](../AI-EVALUATION.md) · [V13 results](AI-BENCHMARK.md)

Gemini Neon coordinated architecture and implementation. Astra 6.3 supplied two independent design reviews against the V12 base. The decisions below summarize those proposals and compare them with the shipped experiment. The score is an internal editorial assessment. The design reviews preceded the completed trial and confer no external audit or endorsement.

## What the challengers changed

**Team A+E · Financial discovery and skeptical CFO.** A buyer already has accounts payable controls. Prioritize the same obligation billed across references, unapplied advances, contractual overbilling and previously funded milestones. Require an independently justified counterfactual, recovery adjustment and a cost per false hold. A premium-only business has little recurring revenue when losses are rare. The implementation tests duplicates and offsets. It does not establish cross-rail reconciliation, contract interpretation or milestone adjudication.

**Team B+C+D · Independent blueprint.** The V12 hybrid caught 14 of 17 intended holds missed by A+ on a small constructed set. Its reviewers used scripted rules. The blueprint recommended signed evidence, explicit uncertainty, compact on-chain custody, off-chain qualification and contribution analysis, plus a stronger baseline and disjoint vendors. This reframed the evaluation around incremental value after accounting.

**Chief architect · Gemini Neon.** Retain transparent on-chain exam commitments and grading, add a configurable shadow tier, and use a relayer for signed four-way findings. Keep local inference and contribution analysis outside Soroban. Split correct-review credits from loss awards. Compare a specialist router with cheaper individual policies before advocating a committee.

| Disagreement | Decision and evidence | Remaining cost or uncertainty |
|---|---|---|
| Move qualification entirely off-chain? | Keep compact commit/reveal and positive/negative thresholds. Both guardians passed the trial exam. | Each paid 202,670 test stroops for qualification. Four cases and no shadow minimum give weak assurance. |
| Can the strongest V12 headline stand for AI lift? | Use D and frozen vendors. M2 added 30 TP and 10 FP. [Full breakdown](AI-BENCHMARK.md) | Advance arithmetic shares credit. Evaluate an enhanced D before pricing neural lift. |
| Route every invoice to a language model? | Dispatch 30 matched cases. Both 3B models added zero verified detections in that run. | Evidence-first message results warrant a fresh holdout. Routing itself missed those categories. |
| Pay only for stopping a bill? | Correct screening also earns credit. [Order 4](TESTNET-EVIDENCE.md) demonstrates a weighted premium after veto unlock. | The bookkeeper determines labels and shares. Independent adjudication and operator profitability remain open. |
| Should more voters always earn more? | Compare all 16 coalitions and [five scaling policies](GUARDIAN-CONTRIBUTION.md). M2 alone beat the committee on buyer NFV. | Additional seats must justify their own review and compute costs. |

## Section 29 · Provisional internal score

V12 uses the original initial assessment. V13 uses the same weights and only the evidence available at this checkpoint. These are judgments, separate from the event's official judging criteria.

| Dimension | Maximum | V12 | V13 | Reason for V13 score |
|---|---:|---:|---:|---|
| Measurable financial value | 20 | 8 | 14 | Priced residual risk with uncertainty, still synthetic |
| Incremental AI contribution | 15 | 3 | 10 | Real models and negative controls, mixed rule and embedding gains |
| End-to-end product | 12 | 11 | 11 | Five orders and both claim types, no buyer ERP |
| Technical originality | 8 | 6 | 7 | Signed findings, shadow tier and two reward paths |
| Stellar and Soroban | 10 | 9 | 9 | Live deployment, bundles, atomic payments and XDR |
| Trust and verifiability | 10 | 8 | 8 | Replayable records, one operator and no inference attestation |
| Economic sustainability | 8 | 4 | 5 | Distinct buyer and system estimates, costly enrollment |
| Guardian participation and network effect | 7 | 4 | 4 | Open exam mechanism, no demonstrated independent market |
| User experience | 5 | 4 | 4 | CLI and MCP access, model setup and exam coordination remain manual |
| Demo | 5 | 4 | 4 | Verified receipts and timed plan, recorded V13 film unverified |
| **Total** | **100** | **61** | **76** | **Below the internal 85-point target** |

## Phase 11 · Independent Astra 6.3 Security & Honesty Review (Team F + G)

After all V13 implementation, live Testnet verification (36/36 txs), and documentation completed, an independent read-only Astra 6.3 reviewer (`Team F + G`) audited the full repository diff, Guardian Kit (222 entries), WASM hash (`0a87725b...`), live RPC receipts, six-pool reconciliation (`5,824,300` stroops), Rust/Node tests, and benchmark claims.

- **Independent Section 29 Score:** **62/100** (14 points below the 76/100 internal provisional assessment; V12 was 61/100).
- **Verified Clean:** 0 valid secret leaks, protected V10–V12 files unchanged, 36/36 live & offline audits passed, 6-pool accounting exact, 40/40 V13 Rust tests & 9/9 V13 Node tests passed.
- **P0 Finding (Disclosed in `AI-BENCHMARK.md`, `v13.js`, `HACKATHON-QA.md`, `SUBMISSION.md`):** A purely deterministic post-hoc comparator (`D + advance reconciliation + matching scope, period, and amount`, zero embeddings or ML) reproduced **300/300** of M2's frozen test decisions (`130 TP, 10 FP, 90.00%` accuracy, `+$7.49` Buyer NFV at 0.1%). M2 is therefore explicitly labeled as a mixed accounting + embedding policy, and isolated embedding value remains unproven on this benchmark.
- **P1 Findings (Disclosed in `PRIVACY-AND-TRUST.md` and `TESTNET-EVIDENCE.md`):**
  1. `v13/src/lib.rs:1087` allows `record_outcome` to record conflicting `was_fraud` labels per guardian on the same order (needs a single authoritative per-order outcome pre-Mainnet).
  2. `v13/src/lib.rs:714–748` retains account-level `tier`, `shadow_correct`, and accuracy counters across renewals even when declared `model`/`family` changes, and committed exams lack a post-reveal grading deadline (reputation is account-scoped, not model-scoped).
  3. `live/v13/playground.mjs:468` finishes local 3B model inference before calling `queue()` to open each 25-second voting window.

| Dimension | Maximum | V12 | V13 Internal | V13 Independent (Astra 6.3) |
|---|---:|---:|---:|---:|
| Measurable financial value | 20 | 8 | 14 | 12 |
| Incremental AI contribution | 15 | 3 | 10 | 4 |
| End-to-end product | 12 | 11 | 11 | 10 |
| Technical originality | 8 | 6 | 7 | 7 |
| Stellar and Soroban | 10 | 9 | 9 | 9 |
| Trust and verifiability | 10 | 8 | 8 | 6 |
| Economic sustainability | 8 | 4 | 5 | 3 |
| Guardian participation & network effect | 7 | 4 | 4 | 3 |
| User experience | 5 | 4 | 4 | 4 |
| Demo | 5 | 4 | 4 | 4 |
| **Total** | **100** | **61** | **76** | **62** |

## What would change the assessment?

First, freeze a stronger D with advance reconciliation and compare it with a single specialist on independently sourced invoices. Then evaluate evidence-first routing without category labels, including benign lookalikes. Finally, run separate operators in shadow mode with nonzero promotion requirements, independently reconciled losses, observed enrollment and screening costs, supplier delays and dispute outcomes. Publish the results even if the company-only policy wins.
