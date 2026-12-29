# Who sees what, and who can be wrong?

[V13 guide](../../V13.md) · [SDK](../../live/src/thirteen.ts) · [Contract](../../v13/src/lib.rs) · [Evidence](TESTNET-EVIDENCE.md)

The public demo uses synthetic records. Never paste a real invoice into this public evidence workflow.

| Actor | Can observe or decide | Remaining trust |
|---|---|---|
| Owner | Registers mandates, supplies the reference and context commitment, funds pools, sets epochs, can pause, cancel open orders, revoke and veto awards. | Can omit an earlier payment, choose an easy exam or submit an incomplete account of the obligation. |
| Bookkeeper | Grades individual votes and supplies prior, deductions, evidence and weights. | Can mislabel outcomes or favor selected voters. The owner can replace this role. |
| Guardian and chosen inference provider | Receive the minimized context, including amounts and potentially sensitive service, message and historical details. | Can retain data, copy a decision or misrepresent a model. A hosted endpoint sees its request. |
| Relayer | Collects signed findings and chooses what to submit before the deadline. | Can delay or omit a ballot. Direct submission is an alternative while voting is open. |
| Public ledger observer | Sees addresses, amounts, timing, references as hashes, decisions, evidence commitments, assessment and payment records. | Can correlate activity, guess low-entropy inputs and link recurring tokens. |

## Before signing

The SDK's `redactContext13` constructs an allowlisted envelope with vendor and entity tokens, currency, amount, period, service, prior payments, credits, PO and message. It scrubs known sensitive values, IBAN-like patterns and long digit strings. Stable hashes permit correlation. Free text, rare services and record IDs can still identify a company. Preview with `immune_v13_redact_preview` in a trusted local client. The client itself may retain the original input.

Use an approved local GGUF where possible. A remote model name identifies a configured endpoint choice. Its hash cannot identify the provider's actual weights. Minimize data before handing it to any client. Obtain access controls, retention rules and contractual permission before sharing real records. Do not publish private contexts, signing keys or exam openings.

The signing helper checks pinned code, open window, prior ballot, credential, key, model, context digest, amount and currency. A duplicate claim requires an unambiguous cited prior with compatible period, amount, service fields and currency when supplied. The software cannot establish that two service descriptions mean the same thing. Unsupported outputs become rejected abstentions in verification and the helper refuses to sign them. A participant can build a different client.

## What the signatures prove

For bundled votes the Ed25519 signature covers the XDR tuple of domain `IMMUNE13_FINDING`, contract address, order ID, reference, context hash, guardian, model, decision, finding code, confidence, evidence root and nonce. The contract accepts up to 16 per bundle. Direct votes use guardian authorization. Both paths use the same per-order voter key. STOP and REVIEW require a positive finding code and nonzero root. On-chain checks cannot open the evidence or establish the truth of a cited record.

The trial has separate keys and declared families under one operator. Model hashes, raw responses and timings support reproduction. They offer no remote execution attestation, independent identity guarantee or proof against coordinated voting. Offline replay checks internal consistency. Live RPC can authenticate ledger inclusion and deployed code while history is available.

## Contract & lifecycle limitations (Phase 11 review)

- **Per-order outcome consistency (`v13/src/lib.rs:1087`).** `record_outcome` accepts `was_fraud` per `(order_id, guardian)` rather than locking a single authoritative fraud boolean per order. A bookkeeper can therefore record conflicting labels for two guardians on the same invoice (covered in `v13/src/tests.rs:626`). Before production custody, enforce one immutable adjudicated outcome per order.
- **Account-scoped probation and renewal (`v13/src/lib.rs:714–748`).** Passing a renewal exam preserves the guardian's existing `tier`, `shadow_correct`, and `tp/fp/tn/fn` counters even if the declared `model` or `family` changes, and committed exams have no post-reveal grading deadline. Reputation and shadow promotion therefore track the Stellar account rather than proving model-specific live qualification.

## Before real custody

Require independent mandate and outcome approvals, one authoritative per-order adjudication record, model-scoped credential renewal with grading deadlines, reconciled source records, operator identity checks, dispute handling, monitored relayer deadlines, tested restoration and incident response. Evaluate output consistency across SDK and benchmark, audit contract and key management independently, and measure false releases as well as false holds. A false ALLOW quorum on a policy-compliant bill can transfer funds. A reward veto cannot reverse that transfer.
