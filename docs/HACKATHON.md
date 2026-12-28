# Stellar Hacks: Full Orbit

The Stellar Development Foundation organizes [Full Orbit on DoraHacks](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail). The submission deadline is **29 December 2026 at 20:00 UTC** (23:00 Istanbul). The prize pool is **$10,000**. The [event summary](https://web3voyager.com/event/stellar-hacks-full-orbit) lists the rubric and deadline. The [submission overview](https://hacklist.io/hackathon/0a9aff86-7e3c-4029-9d84-d500aff4ae50) describes the public repository, deployment and run instructions. Use the organizer's listing for final terms.

| Criterion | Points | What a judge can inspect |
|---|---:|---|
| Working Product | 30 | Verify a paid invoice, a held request and a claimed premium on Testnet. Inspect the contract ID and transaction hashes for the specific version demonstrated. |
| Innovation | 25 | Trace deterministic policy precedence, open qualification and the two voting paths in the [unified vault](ARCHITECTURE.md). |
| Market Fit | 25 | Compare avoidable duplicate costs with investigation costs and [actual pilot fees](ECONOMICS.md). |
| Code Quality | 20 | Reproduce [the benchmark](RESEARCH.md), inspect the contract, and identify [trust assumptions](TRUST-MODEL.md). |

## Why Stellar?

- Soroban's [multidimensional metering](https://developers.stellar.org/docs/learn/fundamentals/fees-resource-limits-metering) prices instructions, ledger access, bytes and storage. Simulate a five-ballot bundle against five individual votes and measure the fee and footprint. One transaction can still do substantial work.
- Native [`ed25519_verify`](https://docs.rs/soroban-sdk/latest/soroban_sdk/crypto/struct.Crypto.html#method.ed25519_verify) lets a relayer submit individually signed guardian ballots. The vault verifies each signature and counts each guardian once across both transports.
- The [Stellar Asset Contract](https://developers.stellar.org/docs/tokens/stellar-asset-contract) exposes native XLM to Soroban. With the native SAC configured, the vault can transfer XLM, record the receipt and advance vendor history atomically. A failed transfer leaves no successful payment record.
- [Fee-bump transactions](https://developers.stellar.org/docs/build/guides/transactions/fee-bump-transactions) let a sponsor pay for an already signed inner transaction. V11 measured this on nine guardian operations. The sponsor has a real expense even when the participant pays zero fees.
- [State archival](https://developers.stellar.org/docs/learn/fundamentals/contract-development/storage/state-archival) gives records an explicit ledger TTL. The V12 storage helpers extend instance and persistent entries at a 17,280-ledger threshold toward 518,400 ledgers. Operators must plan renewal and restoration for rarely touched receipts and credentials.

## Review sequence

Start with the [public source](https://github.com/Foreveranka/immune-protocol) at the submitted revision. Use Node 24+ and npm. No account key is needed for these checks.

```sh
cd live
npm ci --ignore-scripts
npm run build
node v10/offline.mjs
node v11/audit.mjs --offline
node v12/benchmark.mjs --offline
node v12/audit.mjs --offline
node v11/audit.mjs
node v12/audit.mjs
```

1. Open the [V10 Testnet payment](https://stellar.expert/explorer/testnet/tx/47af975d69003a318f907272ad454e1b145f6d2135fdc8ddac0970fba8715b81) and [amount hold](https://stellar.expert/explorer/testnet/tx/f98d46ddc8a69c6c841ffdca33743d358a0390eb6f740af93fe653d5a79da738). The model voted ALLOW in both. The policy changed the outcome.
2. Follow the V11 [payment](https://stellar.expert/explorer/testnet/tx/c49ee763efa8e1ae6e5ac8ce016d7fb608669938441111effab6e3f23f2cc76e), [hold](https://stellar.expert/explorer/testnet/tx/59c6a36f5922d0662f02a4b10f3abd13016ab3f25a700280af641cb1b122adea), [assessment](https://stellar.expert/explorer/testnet/tx/d9bbc4134187268b45ef0aeefeb523a366c28a5099cce274b5a0f7a682511011) and [claim](https://stellar.expert/explorer/testnet/tx/3c81408970aaafa5bcd322064af9ddc5919ab8ccabc60cb19f158b8b1532654c). The two audits without `--offline` require live RPC history. Report any expiry separately from the archive check.
3. Compare A+ with C on the 96 synthetic cases. Inspect the legitimate “Do not skip verification” example that C held. The published run is offline and contains no LLM measurements.
4. Inspect the V12 [manifest](../live/site/twelve.json) and [trial](../live/site/trial12.json). The scripted reviewers both approved order 1. The vault enforced the amount limit. Check the signed bundles in the trial and the shared direct-vote and bundle tests in [Rust](../v12/src/tests.rs).
5. Run `node v12/benchmark.mjs` from `live/` with `IMMUNE_MODEL` and `IMMUNE_BASE` unset to reproduce the scripted run. Setting both sends the synthetic inputs to the configured model endpoint. Label those results separately.

## Phase 8 build and Testnet evidence

The Phase 8 fixes cover guardian revocation, reward accounting, strict model responses and missing evidence. Run `sh verify.sh` at the repository root to compare the optimized WASM and run the contract tests. The [build record](CURRENT-STATE.md) identifies the new hash. The [Phase 8 Testnet vault](https://stellar.expert/explorer/testnet/contract/CBVLJWCIP275OUEXEJJIURRWJWAOR4YSJL77KNCT3WSEOVRH5JNYL3SR) uses this build. See the [29 transactions and fee breakdown](TESTNET-EVIDENCE.md).

To demonstrate a fresh vault, run the following from `live/`. The first command creates accounts and submits Testnet transactions. The second checks that run’s saved evidence without changing the published archive.

```sh
node v12/playground.mjs --confirm
node v12/audit.mjs --offline --sandbox-dir "$HOME/.immune-v12/playground"
```

Include the submitted commit, setup instructions, contract ID, WASM hash and receipt links with the demonstration. This checklist makes no claim of submission or acceptance.
