# V12 decisions

## One vault with two ways to vote

**Decision.** Use a unified vault with direct `vote` and batched `submit_bundle`. Keep voting, reference uniqueness, payment settlement and premium accounting in one state machine.

| Candidate | Normal path after setup | Trade-off |
|---|---|---|
| Unified 5-tx Vault | Queue + three direct votes + settle | Easy to inspect and no relayer dependency. Each additional reviewer needs another transaction. |
| Unified Vault + Signed Ed25519 Committee Bundle | Queue + one bundle + settle, or direct votes | Fewer submissions with a shared eligibility check. Adds signing-format coordination, verification cost and relayer availability risk. **Selected.** |
| Registry + Factory | Registry enrollment, per-tenant deployment and vault calls | Supports discoverability and shared credentials. Adds versioning, cross-contract permissions, lifecycle coordination and another dependency for a first pilot. |

Counts assume one successful submission per step, enough eligible votes and no retries. They exclude registration, exams, assessment, veto and claims. Five individual voters require seven transactions on the direct path. A single bundle of five keeps the nominal count at three. Only a like-for-like fee measurement can establish actual savings.

## Self-service Testnet playground

A visitor should be able to run a complete scenario without waiting for a shared treasury owner to queue a bill. The design gives each session an isolated Testnet vault, synthetic books, separate role keys and disposable funds. Walk through one legitimate payment, one deterministic hold despite approvals and a reworded duplicate stopped by reviewers. Offer direct and relayed votes, then show the assessment, review clock, claim and transaction links. Never solicit a production key or put secret material in a model request.

Isolation avoids granting public write authority over the historical vaults. A single visitor playing all roles demonstrates contract behavior only. Playground readiness requires a repeatable deployment, funding and cleanup path, linked receipts and a tested fresh session. A sandbox flag alone provides no network isolation.

## Revisit conditions

- Consider a registry when independent tenants need portable credentials and agree on issuer, revocation and liability rules.
- Change the default vote transport if simulation and receipts show bundle verification or missed deadlines cost more than direct voting.
- Expand deterministic checks when accounting exports provide reliable PO detail. Re-run [A+](RESEARCH.md) before attributing any gains to a model.
- Require a credible identity and adjudication process before tying significant money to [guardian quality](TRUST-MODEL.md).
