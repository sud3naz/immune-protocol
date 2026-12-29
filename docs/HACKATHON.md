# Stellar Hacks · Full Orbit

[Official event and deadline](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) · [Rules](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules) · [Submission](../SUBMISSION.md) · [Run the demo](../README.md#how-to-run)

The event page showed an extended deadline of **1 January 2027, 17:00 UTC (20:00 Istanbul)** on 29 December 2026. The organizer’s countdown governs.

## Review the current submission

| Criterion | Points | Reproducible check |
|---|---:|---|
| Working product | 30 | [Open the demo](https://immune-full-orbit.vercel.app/#nova). Read the settled order, change the requested amount on the unresolved order and verify the exact excess. Inspect [four recorded transactions](../live/site/reconcile-chain.json). |
| Innovation | 25 | [Inspect the retrieval policy](../live/site/match-policy.js). Switch from a free-text description to an exact reference. [Soroban](../reconcile/src/lib.rs) performs the balance calculation independently of the suggestion. |
| Market fit | 25 | Two same-amount invoices to one supplier need different handling. [The original experiment](../live/site/nova-evidence.json) missed one duplicate. [Compare the retrieval methods](../reconcile/README.md) to see the cost of sending more cases to manual review. |
| Code quality | 20 | [Build and test](../README.md#verify-from-a-clean-checkout), review the [vault code](../v13_nova/src/lib.rs), replay the [archived receipts](../live/site/nova-archive.json) and [inspect the MCP server](../live/nova/inspect-mcp.mjs). |

The original NOVA run contains seven scenarios. The later read-only contract reuses orders 3 and 4 without changing any payout. Five model processes shared one operator. The hosted site replays model responses. Live checks simulate reads against Testnet. No real customer funds or proven savings are claimed.

## Historical engineering notes

The material below concerns V10–V12. The current submission has separate contract IDs and verification commands.

## Why Stellar?

- Soroban's [multidimensional metering](https://developers.stellar.org/docs/learn/fundamentals/fees-resource-limits-metering) prices instructions, ledger access, bytes and storage. Simulate a five-ballot bundle against five individual votes and measure the fee and footprint. One transaction can still do substantial work.
- Native [`ed25519_verify`](https://docs.rs/soroban-sdk/latest/soroban_sdk/crypto/struct.Crypto.html#method.ed25519_verify) lets a relayer submit individually signed guardian ballots. The vault verifies each signature and counts each guardian once across both transports.
- The [Stellar Asset Contract](https://developers.stellar.org/docs/tokens/stellar-asset-contract) exposes native XLM to Soroban. With the native SAC configured, the vault can transfer XLM, record the receipt and advance vendor history atomically. A failed transfer leaves no successful payment record.
- [Fee-bump transactions](https://developers.stellar.org/docs/build/guides/transactions/fee-bump-transactions) let a sponsor pay for an already signed inner transaction. V11 measured this on nine guardian operations. The sponsor has a real expense even when the participant pays zero fees.
- [State archival](https://developers.stellar.org/docs/learn/fundamentals/contract-development/storage/state-archival) gives records an explicit ledger TTL. The V12 storage helpers extend instance and persistent entries at a 17,280-ledger threshold toward 518,400 ledgers. Operators must plan renewal and restoration for rarely touched receipts and credentials.

## V10–V12 review sequence

Start with the [public source](https://github.com/sud3naz/immune-protocol) at the submitted revision. Use Node 24+ and npm. No account key is needed for these checks.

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
