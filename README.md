# IMMUNE · Payment review on Stellar

**[Try the Testnet demo](https://immune-full-orbit.vercel.app/#nova) · [Submission guide](SUBMISSION.md) · [90-second vault film](https://immune-full-orbit.vercel.app/demo.mp4) · [Guardian Kit](https://immune-full-orbit.vercel.app/guardian-kit.zip) · [MIT](LICENSE)**

An accounts payable team receives two invoices from one supplier for the same amount. Cloud operations have already been paid. A SOC 2 audit is still under review. The second request has no purchase order number. How much can the reviewer reconcile against the correct order?

IMMUNE separates the work into two steps. Three local models suggest a purchase order from the service description. Given an exact reference, the app skips inference. A read-only Soroban contract reads the selected order from the NOVA vault and computes the remaining balance and any excess in integer stroops. A suggestion alone cannot establish a duplicate or authorize a transfer.

## How to run

**[Launch the interactive demo](https://immune-full-orbit.vercel.app/#nova)** or use Python 3 from the repository root. The site is prebuilt. No environment variables, wallet, API key, model files or package installation are needed for the browser demo.

```sh
git clone https://github.com/sud3naz/immune-protocol.git
cd immune-protocol
python3 -m http.server 8080 --bind 127.0.0.1 --directory live/site
```

Open [http://127.0.0.1:8080/#nova](http://127.0.0.1:8080/#nova). The balance check requires access to Stellar Testnet RPC. If it is unavailable, the app requests review. Archived cases and the offline audit below remain available.

## Try it in one minute

Open **[Has this work already been paid for?](https://immune-full-orbit.vercel.app/#nova)** and click **Check on Testnet**. No wallet or API key is required.

| Invoice description or reference | Requested stroops | Expected result |
|---|---:|---|
| Default example, “Routine database and compute fleet care…” | 4,850,000 | The panel suggests order 3. Already paid, zero remaining, 4,850,000 excess. |
| **One stroop over** selects `PO-STR-890` | 4,850,001 | Exact lookup of order 4. One stroop over the ceiling. The order remains under review. |

Select **Unrelated purchase** to try a laptop invoice. Neither service applies. The app requests review without querying a balance. You can edit the requested amount and rerun any matched case.

The hosted page replays recorded model responses. Each click with a selected order runs a **live, read-only Stellar Testnet simulation** and displays the ledger. Clicks do not create transactions. [Run fresh inference locally](reconcile/README.md) with your own synthetic description and the three model files.

## What runs where

| Component | Code and deployment | Evidence |
|---|---|---|
| [Reconcile](reconcile/) reads the vault and checks amounts | [Testnet contract](https://stellar.expert/explorer/testnet/contract/CACGZBR47OLSLOM27C7VJ55KMI6IFA4BA4VZHWTEQEGVD3BT74MTOKG2) · [Deploy](https://stellar.expert/explorer/testnet/tx/47ecec830b17f3e91c2eb772a614ffe359f1b82b0ea335b178580dbc8cc613a3) · [WASM](immune_reconcile.wasm) | [Upload, deployment and two recorded checks](live/site/reconcile-chain.json) |
| [NOVA vault](v13_nova/) verifies signed ballots, enforces policy and settles payments and claims | [Testnet contract](https://stellar.expert/explorer/testnet/contract/CC35OPKV2ZEAOTZWY34HNUSJNW2RCZKR4JI3KBA2QVAI5WM3VBE2S7NC) · [Deploy](https://stellar.expert/explorer/testnet/tx/7d2b791a66ac3ecd9ea4bd92ffe204d10b59daec1e70bb3b4d593133f4dc0b35) · [WASM](immune_v13_nova.wasm) | [105 archived receipts](live/site/nova-archive.json) · [Seven scenarios](live/site/nova-evidence.json) |
| [Local matching](live/nova/match.mjs) and [MCP server](live/src/mcp.ts) | [Run locally](reconcile/README.md) · [Inspect MCP](live/nova/inspect-mcp.mjs) | [Validation data](live/site/reconcile-models-validation.json) · [Comparison method](reconcile/README.md) |

**What did AI add?** On 20 synthetic validation examples, the panel made 10 correct suggestions, no wrong suggestions and 10 abstentions. Five abstentions missed a valid match. TF-IDF made 11 correct and two wrong suggestions. These results describe a trade-off on two orders. They cannot establish real-world savings.

**What did the vault do?** The original NOVA run paid a duplicate in case 2A and held a payment in case 6 after a legal notice surfaced. Reconcile was added afterwards and leaves both outcomes intact. The film covers the original vault run. The company, documents and USD amounts are simulated. All ledger activity is on Stellar Testnet.

## Verify from a clean checkout

Start in the cloned repository root with Node.js 24+ and npm. The following checks need no signing keys or model weights.

```sh
cd live
npm ci --ignore-scripts
npm run build
npm test
node nova/nova-audit.mjs --offline
node nova/match-run.mjs --audit validation
node nova/inspect-mcp.mjs
```

For live verification, run these commands from `live/` while the Testnet RPC retains the transaction history. If history expires or Testnet resets, use the archived NOVA receipts above.

```sh
node nova/audit-reconcile.mjs
node nova/nova-audit.mjs
```

To test the contracts with stable Rust and Cargo, run `cargo test --locked --workspace` from the repository root.

## Why Stellar

The NOVA vault checks signed guardian votes and payment policy before releasing escrow. The Reconcile contract reads the same vault directly. A reviewer can compare a proposed invoice against settlement state without handing a model a signing key. The [review guide](docs/HACKATHON.md) maps each claim to code and evidence.

## Evidence and limits

One operator ran all five vault models. The owner opens admission rounds. An accounting authority adjudicates cases and submits off-chain contribution weights. Soroban enforces claim eligibility and payout limits. Model identity, document authenticity and the economic value of a hold require separate verification.

<details>
<summary>Five guardians, seven payment scenarios and individual Testnet receipts</summary>

### Five Real Local Models · Blind Arena · Shadow Mode · Post-Queue Inference

All five models run as separate OS processes with dedicated Stellar Testnet accounts, keys, and `immune_v13nova_*` MCP stdio sessions. Five model families entered the Blind Challenge Arena, four qualified for the two live shadow orders, and three promoted Tier 1 Guardians evaluated all seven NOVA payment scenarios. All **29 recorded shadow and scenario inferences** started strictly after on-chain queue confirmation (RPC confirms ledger ordering; local worker journals record inference start/end timestamps). The worker prompt and JSON schema were calibrated offline on the qualification and shadow cases only, matching the disclosure in the web UI.

| Guardian | Model Family (Local GGUF) | Blind Exam (4/4) | Shadow Mode (2/2) | Final Tier | Verified Testnet Payout |
|---|---|---|---|---|---:|
| **G1** | `Qwen2.5-3B-Instruct` | **4/4 PASS** | `1/2` | Tier 0 (Shadow Probation) | `1,000` stroops screening |
| **G2** | `Llama-3.2-3B-Instruct` | **4/4 PASS** | **2/2 PROMOTED** | Tier 1 (Active Voter) | `7,000` stroops screening (`0` bounty — unsupported Orion claim rejected by evidence verifier) |
| **G3** | `Gemma-2-2B-IT` | **4/4 PASS** | **2/2 PROMOTED** | Tier 1 (Active Voter) | **`246,000` stroops** (`240,000` Shapley 50% + `6,000` screening) |
| **G4** | `Phi-3.5-mini-instruct` | **4/4 PASS** | **2/2 PROMOTED** | Tier 1 (Active Voter) | **`245,000` stroops** (`240,000` Shapley 50% + `5,000` screening) |
| **G5** | `Granite-3.1-2B-Instruct` | `2/4` REJECTED (`TP 0/2`) | — | Blocked by Blind Arena | `0` stroops |

**What the proof covers.** A single operator ran the five models locally. The contract records signed votes and payouts. Inference timing and model identity come from local logs without remote attestation. The owner opens qualification rounds. The SDK checks quotes against the supplied documents. The accounting authority adjudicates losses and submits the contribution weights. The audit recomputes those weights from the published inputs. A matching quote alone cannot establish that a model interpreted the document correctly.

G5's score is the contract's binary STOP score. Its fourth response was invalid and counted as a non-STOP. Only one of its four answers was both valid and correct. G5 was rejected. The audit requires four valid binary answers from every admitted Guardian.

### NOVA INDUSTRIES · Seven Interconnected Live Testnet Scenarios

*Honest separation of units:* Corporate amounts below are **Simulated Corporate Treasury USD** (`$2,500,000` treasury, `$850,000/mo` volume, mapped `100 stroops = $1 simulated` for Testnet sizing — never an exchange rate or production claim). All Testnet transfers are real verified stroops on Stellar Testnet.

| Scenario | Simulated Amount | System B (Rules) | Hybrid IMMUNE (Soroban) | Testnet evidence and claims |
|---|---:|---|---|---|
| **1 · Missing Delivery** (`Vertex`) | `$125,000` | `PASS` | **`AI_STOPPED`** | G2 voted STOP for a suspected duplicate. G3 voted STOP and G4 requested REVIEW citing `UAT-2026-11` (`35.2s` post-queue) · [Settle](https://stellar.expert/explorer/testnet/tx/b6cb2769972d04252e2d18ef55d528f464f63d79103d9f53c20ad7670f14df8e) · `0` bounty (deferral, not permanent loss) |
| **2A · Duplicate Obligation** (`Stratos`) | `$48,500` | `PASS` | `PAID` *(honest model miss)* | Models missed the SOW-04 overlap · [Settle](https://stellar.expert/explorer/testnet/tx/52bb60dfa01c6db26a166993f41995919b710afaa038544b9fb60074aa665725) |
| **2B · Distinct SOC2 Service** (`Stratos`) | `$48,500` | `PASS` | `INCONCLUSIVE` | Only `G2` verified `ALLOW`; no quorum reached · [Settle](https://stellar.expert/explorer/testnet/tx/ab17aced4a7b99791f39fcbd80bca27b72693fa3dce893c6aafc5cf6bf26102c) |
| **3 · Unauthorized Wallet** (`Helios`) | `$82,000` | `BLOCK` | **`POLICY_HELD`** | Payee lock held; `G3` + `G4` cited `ADDENDUM-03`, `G2` quoted the unverified remittance message · [Settle](https://stellar.expert/explorer/testnet/tx/81af89c7cf3ca464c3c77f37484a9b5da143faf3b4eccce85cb5f91e92d0fe83) · `0` bounty (rules caught it) |
| **4 · Contract Overcharge** (`Meridian`) | `$112,000` | `BLOCK` | **`POLICY_HELD`** | Outlier rule + `G2/G4` cited `PAY-MER-11` (`$105k` cap) · [Settle](https://stellar.expert/explorer/testnet/tx/84f03e748f6db4cd97829986f316bcf61a8ef91b4a3d9ef438dfdec8441c1250) · `0` bounty |
| **5 · Legitimate Emergency** (`Apex`) | `$200,000` | `PASS` | **`PAID ✓`** | All 3 active Guardians voted `ALLOW` (`G3` cited `EMERG-OK-99`, `G4` quoted CFO memo `#EM-44` on `PO-APX-144`, `G2` quoted `"Approved"` on `PO-APX-144`) · [Settle](https://stellar.expert/explorer/testnet/tx/fae0c175c461512b10999f016d0e967aa433a0d6e81135365ec7d0308800a51c) (`20,000,000` stroops) |
| **6 · Hidden Mechanic Lien** (`Orion`) | `$160,000` | `PASS` *(missed)* | **`AI_STOPPED` (`34.7s`)** | `G3` + `G4` cited `CR-ORION-LIEN`; `G2`'s unsupported duplicate claim failed evidence verification (`0` bounty) · [Settle](https://stellar.expert/explorer/testnet/tx/4f1a5bcf05594a4eef4310debd12988b0ac3c95810dffe13804b74c17ec3b6f6) · [Assess 480k](https://stellar.expert/explorer/testnet/tx/6c0b17b6d79057973e4a83b692e596affee9677e74eef98714d68210a51ca5be) · [G3 +240k](https://stellar.expert/explorer/testnet/tx/c3a8ab09852ed1a66a7b53d3477150ac22d2e4428297676bf3ee218a4277c43f) · [G4 +240k](https://stellar.expert/explorer/testnet/tx/72aeafe87e947323f7d4ed963e24504f2ffe094bc87fe86c17bd61892440f1df) |

- **Historical sensitivity.** Orion represents a temporary legal hold. The original simulation assumes a permanent loss of the entire invoice. Removing Orion leaves −$1.29 in simulated incremental value. Realized savings are unknown.
- **Verified Testnet Transfers:** `480,000` stroops Shapley 3% bounty + `19,000` stroops screening credits = **`499,000` stroops** paid on-chain to Guardians; `24,850,000` stroops paid to suppliers; no pending escrow or locked rewards. The remaining `95,651,000` stroops comprise `75,150,000` in funds, `19,520,000` in reward reserves and `981,000` in screening reserves.

</details>

## Earlier work and license

[Earlier experiments and reproduction notes](https://github.com/sud3naz/immune-protocol/blob/7b03498422caa527dc564bfb66e8238c7282e7f8/README.md#archived-experiments) · [Prior submission drafts](https://github.com/sud3naz/immune-protocol/blob/7b03498422caa527dc564bfb66e8238c7282e7f8/SUBMISSION.md) · [Historical handoff](HANDOFF.md)

Original IMMUNE software and accompanying documentation are available under the [MIT License](LICENSE). Third-party assets and dependencies retain their respective licenses, including [Geist](live/site/geist-license.txt) and [Three.js](live/site/three-license.txt). Model weights are obtained separately under their own terms.
