# Protocol history · V10 → V11 → V12

These versions have separate Testnet contracts. Each uses synthetic data. Version numbers describe experiments and do not imply a transfer of balances, permissions or credentials.

## V10 · Vendor history before settlement

[Guide](../V10.md) · [Vault](https://stellar.expert/explorer/testnet/contract/CC6V7EXQMJTB5LIS74WM2AGRXQAJBXCPXLZAD3VWD6A5XKIBCVU34JHC) · [Manifest](../live/site/ten.json) · [Archive](../live/site/archive10.json)

- Combined signed accounting records, witness reports, a five-seat decision process and a vendor mandate. Compared a fixed nine-payment history with a rolling window and tracked cumulative spend.
- Paid 90,000 test stroops. The median moved from 100,000 to 99,000. Held 124,500 on amount and 100,000 on recipient. All 18 recorded model responses were ALLOW. Deterministic checks explain both holds.
- Demonstrated local Beancount reconciliation. The three witness environments shared an administrator and model.

## V11 · Open participation and paid STOP votes

[Guide](../V11.md) · [Vault](https://stellar.expert/explorer/testnet/contract/CD53GL7U5UGEXGNYM6K4NVD7FTJBW4GZCCF3DKR6GUYKFK4675QRZUNB) · [Manifest](../live/site/eleven.json) · [Archive](../live/site/archive11.json)

- Introduced a separate fixed-payee pilot with a 40-case exam, 14-day credentials, direct votes, 45-second voting and veto periods, bookkeeper assessment and equal shares for qualifying STOP voters.
- [First run](../live/site/trial11.json) · 26 transactions, 400,000 paid, 400,000 duplicate held, 3 × 4,000 claimed. Fees totaled 1,044,750.
- [Sponsored run](../live/site/sponsored11.json) · 14 transactions, 800,000 paid, 800,000 duplicate held, 2 × 12,000 claimed. Fees totaled 588,660 including 313,718 paid by the fee-bump sponsor for nine operations.
- The [Qwen probe](../live/site/probe11.json) missed both paid examples after a perfect exam. The [fee analysis](ECONOMICS.md) showed why a guardian may lose money even when a claim succeeds.

## V12 · One vault for mandates and qualified votes

[Guide](../V12.md) · [Vault](https://stellar.expert/explorer/testnet/contract/CBVLJWCIP275OUEXEJJIURRWJWAOR4YSJL77KNCT3WSEOVRH5JNYL3SR) · [Manifest](../live/site/twelve.json) · [Archive](../live/site/archive12.json)

- Combined per-vendor history, escrow, reference consumption, exams, ballots and reward liabilities. Policy takes precedence at settlement. V12 uses owner-supplied context commitments. V10's separate book and witness signature workflow remains specific to V10.
- Added owner-opened exam epochs with committed answers, a per-class threshold and a registered ballot key. Direct votes and bundles of up to 16 individually verified Ed25519 signatures consume the same vote slot. The pilot requires two declared families on the winning side.
- Added quality-weighted premium shares and separate live outcome counters. Veto now unlocks the prior award reservation. The consumed invoice reference stays consumed. Added expiry accounting and controls for pause, cancellation, vendor activity and role changes.
- Shipped a self-service [playground](../live/v12/playground.mjs), [participant CLI](../live/v12/participant.mjs), [SDK and 15 MCP tools](../live/src/twelve.ts), [live and offline verifier](../live/v12/audit.mjs) and [96-case offline evaluation](AI-EVALUATION.md).
- Phase 8 blocks revoked guardians from exams and voting, tracks reclaimed rewards separately and fails the audit when the manifest is missing.
- [Recorded run](TESTNET-EVIDENCE.md) · 29 transactions including deployment. One supplier payment of 90,000, one policy hold despite two approvals, two duplicate stops, one veto and two claims of 1,350. Guardian ballot signing cost zero stroops. Total fees including upload were 57,891,482.

See [remaining issues](REMAINING-ISSUES.md) for unresolved dependencies and [roadmap](ROADMAP.md) for proposed work.
