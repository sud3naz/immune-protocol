# Reconcile a request against NOVA

Two orders from the same supplier, for the same amount, have different settlement states. The service description helps a reviewer find the likely order. Only a reference confirmed against the purchase records can establish which order the invoice belongs to.

## What the contract checks

[Reconcile on Testnet](https://stellar.expert/explorer/testnet/contract/CACGZBR47OLSLOM27C7VJ55KMI6IFA4BA4VZHWTEQEGVD3BT74MTOKG2) calls the original NOVA order getter. It checks the context commitment, vendor, destination, settlement timestamp and positive integer amounts. The SDK also checks the deployed code hashes. An order's original amount is its ceiling in this illustration. NOVA pays in full only in state 1. Its separate paid field tracks guardian claims.

| NOVA order | Testnet state | Ceiling in stroops | Paid | Remaining against this order |
|---|---|---:|---:|---:|
| [3](https://stellar.expert/explorer/testnet/tx/a1b0295da824cd0c39a62be8c8ba53871b233e1dd72a8e081cd0a8b9011abf73) | Paid | 4,850,000 | 4,850,000 | 0 |
| [4](https://stellar.expert/explorer/testnet/tx/d0f0eee3447790b2750bc8d4558e2232ac03630679927fa60953b0051becbb37) | Inconclusive | 4,850,000 | 0 | 4,850,000 |

Excess = max(0, requested − remaining). Inconclusive orders always require review. The contract cannot sign, move money, override a hold, verify a document's origin or see payments outside the selected order. A match cannot prove a new invoice is a duplicate. The original seven settlements, bounty logic and recorded model misses remain unchanged.

## Reproduce

From the repository root run the following commands with Rust, wasm32v1-none and Node 24+.

```sh
cargo test --locked -p immune-reconcile
cargo build --locked --release --target wasm32v1-none -p immune-reconcile
cd live
npm ci --ignore-scripts
npm run build
node --test tests/reconcile.test.mjs
node nova/match-run.mjs --audit validation
node nova/audit-reconcile.mjs
node nova/match-run.mjs --check 'PO-STR-890' 4850001
```

The audit needs Testnet RPC history for the four transactions. Historical receipts can age out. The local archive remains available. The MCP tool `immune_reconcile_order` accepts orderId 3 or 4 and amount as a string of positive integer stroops. No key is required.

For fresh inference, install the pinned llama.cpp binding with `npm ci --prefix v7` from live/. Place the G2, G3 and G4 GGUF files listed in [the roster](../live/nova/nova-audit.mjs) in ~/.cache/immune13. Run `node nova/serve-match.mjs` and open http://127.0.0.1:7497/#nova. Use synthetic data. The model sees a description and two candidate service names. The CLI also accepts `node nova/match-run.mjs --check 'Keeping our hosted applications responsive under load' 4850000`. To regenerate the recorded reports on a disposable checkout run `node nova/match-run.mjs --run` and `node nova/match-run.mjs --run validation`. These commands overwrite the corresponding JSON files. Hardware can affect output.

## Does the AI help?

Each of three local model families sees both orderings. Inconsistent answers abstain. Two matching stable votes are required. Short descriptions and some mixed services go to review. A supplied structured PO reference skips inference. The website replays recorded model output and runs live read-only Soroban simulations on demand. Only the local server runs fresh models.

The development set has 20 synthetic examples. Two ambiguous cases fooled the raw panel. We added a short/mixed description check and measured a separate 20-case set with fixed settings. All examples and labels are authored here. No external blind sample, independent operators or inference attestation.

| Validation set | Correct matches | Wrong suggestions | Missed match | Correct abstentions |
|---|---:|---:|---:|---:|
| Keyword patterns | 5 | 0 | 10 | 5 |
| Character trigram TF-IDF | 11 | 2 | 4 | 3 |
| Local panel | 10 | 0 | 5 | 5 |
| Panel with checks | 10 | 0 | 5 | 5 |

TF-IDF uses development labels and the two PO descriptions. The 0.18 threshold was selected by leave-one-out on development data. This additional comparison was built after seeing the panel results. On this small set, the panel avoids two wrong suggestions at the cost of missing one additional match. Financial value depends on review costs and inference costs. The benchmark does not measure savings or establish that AI is required.
