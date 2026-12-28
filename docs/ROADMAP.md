# From Testnet to a treasury pilot

V12 has [four synthetic orders and 29 Testnet transactions](TESTNET-EVIDENCE.md). The following stages are proposed release criteria. No Mainnet authorization, launch date, customer deployment or commercial terms have been agreed.

## 1. Reproduce the result outside the project

- Give an independent team the revision, [build instructions](../V12.md), artifact digest and evidence. Ask them to reconcile the transfer events, rerun the playground and publish their own receipts. Keep historical manifests separate.
- Have different organizations control their own keys, infrastructure and model providers. Define enrollment, identity verification, revocation, re-entry and conflict-of-interest rules. Test an unpublished exam with an independent publisher.
- Measure shared dependencies across reviewers. If claiming verified model execution, bind model, prompt, runtime, input commitment and output to verifiable trusted execution environment (TEE) attestations. Document what the attestation excludes.

**Exit evidence** · Independently produced receipts for direct and relayed votes, operator ownership records, a tested revocation process and explicit evidence for each inference claim.

## 2. Run in parallel with accounts payable

- With an authorized partner, map vendor IDs, canonical references, paid history, PO amendments, reversals and settlement events to real ERP records. Start in observation mode. Exercise idempotent write-back and reconciliation in a test tenant before enabling payment authority.
- Minimize invoice data. Encrypt context per authorized reviewer, rotate keys, restrict model-provider access, and test revocation, deletion and audit retention. Review what public metadata still exposes.
- Freeze policy, prompts and scoring. Commission unseen language, supplier and time splits. Compare live models with [A, A+, B and C](AI-EVALUATION.md). Track false holds, missed obligations, operator disagreement, latency and cost per screen at the partner's observed prevalence.

**Exit evidence** · A reconciled ERP journal after retries and reversals, a privacy review, and an independently labeled evaluation with acceptance thresholds agreed before scoring.

## 3. Establish reliable operations and pricing

- Deploy independently operated relayers and keepers for ballot delivery, settlement, claim assistance and storage maintenance. Test unavailable relays, direct-vote fallback, missed deadlines, low balances, RPC outages, TTL restoration and incident escalation.
- Define who can assess a loss, dispute a veto and review incorrect ALLOW and STOP decisions. Audit ungraded outcomes and reward concentration. Reconcile reserved, expired and paid amounts.
- Measure matched direct and bundle fees. Pilot metered screening subscription billing, sponsor budgets, refunds and invoice reconciliation separately from success premiums. Validate unit costs against [measured fees and illustrative pricing](ECONOMICS.md).

**Exit evidence** · A fault-drill report, monitored service targets, a documented appeals process and a billing ledger tied to delivered screens and actual expenses.

## 4. Review before Mainnet custody

Commission an independent smart-contract security audit of the release candidate, including authorization, escrow, reward accounting, token assumptions and storage lifecycle. Include the SDK signing flow and operational key custody in the review scope. Resolve findings, obtain retests and verify the optimized artifact against the approved source revision.

Require sign-off from the treasury, security, privacy and operations owners on asset selection, exposure caps, multisignature custody, emergency pause, recovery and migration. Any initial release should start with bounded exposure and a documented stop procedure. Revisit every [remaining issue](REMAINING-ISSUES.md) before increasing limits.
