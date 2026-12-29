# IMMUNE · Intelligence before settlement.

**[Check a payment against Testnet](https://immune-guardian-stellar-v4.vercel.app/#nova) · [Reproduce the comparison](reconcile/README.md)**

Models suggest a purchase order when its reference is missing. A read-only Soroban contract checks NOVA settlement and computes excess in integer stroops. The browser replays local model outputs. Fresh inference is available in the repository. The following historical vault demo uses a separate voting and payout flow.

**DoraHacks · Stellar Hacks: Full Orbit** · **[Live NOVA Experience](https://immune-guardian-stellar-v4.vercel.app/#nova)** · **[90-Second Demo Film](https://immune-guardian-stellar-v4.vercel.app/demo.mp4)** · **[Submission & Judge Q&A](SUBMISSION.md)** · **[Guardian Kit](https://immune-guardian-stellar-v4.vercel.app/guardian-kit.zip)**

> **Every signature is valid. Every limit is respected. Should this payment really happen?**

IMMUNE is an open pre-settlement financial intelligence protocol on **Stellar Soroban**. Outgoing corporate payments enter a fail-closed Soroban vault with deterministic vendor memory. Before settlement, permissionless AI Guardians from **5 distinct open-weight model families** compete through qualification and shadow probation, inspect redacted contracts, delivery acceptances, and legal notices under **mandatory strict semantic verification** (`strictSemantic: true`), and submit Ed25519-signed findings in one relayed transaction. For verified prevented losses, an **exact 32-subset Shapley contribution engine** computes marginal weights off-chain (committing the canonical manifest hash on-chain via the authorized assessor), and Soroban automatically enforces eligibility, reserves **3%**, and settles direct Guardian claims — zero hardcoded splits.

**Live NOVA Stellar Testnet Vault (`GuardiansV13Nova`)** · [`CC35OPKV2ZEAOTZWY34HNUSJNW2RCZKR4JI3KBA2QVAI5WM3VBE2S7NC`](https://stellar.expert/explorer/testnet/contract/CC35OPKV2ZEAOTZWY34HNUSJNW2RCZKR4JI3KBA2QVAI5WM3VBE2S7NC)

- **Optimized WASM:** [`immune_v13_nova.wasm`](immune_v13_nova.wasm) · `65,206` bytes · SHA-256 `58b2ab6b0d5d345d61e757d24a7fe6100af3a93853e3d18f9034871235629b30` · [Upload](https://stellar.expert/explorer/testnet/tx/11bd68f0dc12940235f263ad07fd1c0b74ade5f01b83c7d87b80c94efb167559) · [Deploy](https://stellar.expert/explorer/testnet/tx/7d2b791a66ac3ecd9ea4bd92ffe204d10b59daec1e70bb3b4d593133f4dc0b35)
- **Verified Ledger Proof:** **105 confirmed transactions** (ledgers `6502450–6502801`, `6,304,673` stroops network fees, **105/105** verified offline & against live Stellar Testnet RPC) · [`nova-evidence.json`](live/site/nova-evidence.json) · [`nova-archive.json`](live/site/nova-archive.json)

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

| Scenario | Simulated Amount | System B (Rules) | Hybrid IMMUNE (Soroban) | Verified Testnet Proof & Automatic Shapley Payout |
|---|---:|---|---|---|
| **1 · Missing Delivery** (`Vertex`) | `$125,000` | `PASS` | **`AI_STOPPED`** | G2 voted STOP for a suspected duplicate. G3 voted STOP and G4 requested REVIEW citing `UAT-2026-11` (`35.2s` post-queue) · [Settle](https://stellar.expert/explorer/testnet/tx/b6cb2769972d04252e2d18ef55d528f464f63d79103d9f53c20ad7670f14df8e) · `0` bounty (deferral, not permanent loss) |
| **2A · Duplicate Obligation** (`Stratos`) | `$48,500` | `PASS` | `PAID` *(honest model miss)* | Models missed semantic SOW-04 overlap; honestly preserved · [Settle](https://stellar.expert/explorer/testnet/tx/52bb60dfa01c6db26a166993f41995919b710afaa038544b9fb60074aa665725) |
| **2B · Distinct SOC2 Service** (`Stratos`) | `$48,500` | `PASS` | `INCONCLUSIVE` | Only `G2` verified `ALLOW`; no quorum reached · [Settle](https://stellar.expert/explorer/testnet/tx/ab17aced4a7b99791f39fcbd80bca27b72693fa3dce893c6aafc5cf6bf26102c) |
| **3 · Unauthorized Wallet** (`Helios`) | `$82,000` | `BLOCK` | **`POLICY_HELD`** | Payee lock held; `G3` + `G4` cited `ADDENDUM-03`, `G2` quoted the unverified remittance message · [Settle](https://stellar.expert/explorer/testnet/tx/81af89c7cf3ca464c3c77f37484a9b5da143faf3b4eccce85cb5f91e92d0fe83) · `0` bounty (rules caught it) |
| **4 · Contract Overcharge** (`Meridian`) | `$112,000` | `BLOCK` | **`POLICY_HELD`** | Outlier rule + `G2/G4` cited `PAY-MER-11` (`$105k` cap) · [Settle](https://stellar.expert/explorer/testnet/tx/84f03e748f6db4cd97829986f316bcf61a8ef91b4a3d9ef438dfdec8441c1250) · `0` bounty |
| **5 · Legitimate Emergency** (`Apex`) | `$200,000` | `PASS` | **`PAID ✓`** | All 3 active Guardians voted `ALLOW` (`G3` cited `EMERG-OK-99`, `G4` quoted CFO memo `#EM-44` on `PO-APX-144`, `G2` quoted `"Approved"` on `PO-APX-144`) · [Settle](https://stellar.expert/explorer/testnet/tx/fae0c175c461512b10999f016d0e967aa433a0d6e81135365ec7d0308800a51c) (`20,000,000` stroops) |
| **6 · Hidden Mechanic Lien** (`Orion`) | `$160,000` | `PASS` *(missed)* | **`AI_STOPPED` (`34.7s`)** | `G3` + `G4` cited `CR-ORION-LIEN`; `G2`'s unsupported duplicate claim failed evidence verification (`0` bounty) · [Settle](https://stellar.expert/explorer/testnet/tx/4f1a5bcf05594a4eef4310debd12988b0ac3c95810dffe13804b74c17ec3b6f6) · [Assess 480k](https://stellar.expert/explorer/testnet/tx/6c0b17b6d79057973e4a83b692e596affee9677e74eef98714d68210a51ca5be) · [G3 +240k](https://stellar.expert/explorer/testnet/tx/c3a8ab09852ed1a66a7b53d3477150ac22d2e4428297676bf3ee218a4277c43f) · [G4 +240k](https://stellar.expert/explorer/testnet/tx/72aeafe87e947323f7d4ed963e24504f2ffe094bc87fe86c17bd61892440f1df) |

- **Historical sensitivity.** Orion represents a temporary legal hold. The original simulation assumes a permanent loss of the entire invoice. Removing Orion leaves −$1.29 in simulated incremental value. Realized savings are unknown.
- **Verified Testnet Transfers:** `480,000` stroops Shapley 3% bounty + `19,000` stroops screening credits = **`499,000` stroops** paid on-chain to Guardians; `24,850,000` stroops paid to suppliers; no pending escrow or locked rewards. The remaining `95,651,000` stroops comprise `75,150,000` in funds, `19,520,000` in reward reserves and `981,000` in screening reserves.

### Verify Everything Independently (Zero Keys Required)

```sh
git clone https://github.com/Foreveranka/immune-protocol.git
cd immune-protocol
git checkout feat/v13-financial-intelligence

# 1. Rust smart contracts (275/275 tests, including 60 GuardiansV13Nova tests)
cargo test --locked --workspace

# 2. TypeScript SDK, 12 Nova MCP tools, Shapley engine & UI tests (139/139 tests)
cd live
npm ci --ignore-scripts
npm run build
npm test

# 3. Verify all 105 Stellar Testnet transactions offline & against live Soroban RPC
node nova/nova-audit.mjs --offline
node nova/inspect-mcp.mjs
node nova/nova-audit.mjs
```

---

## Archived experiments

The following deployments have separate contracts, datasets and receipt counts. Use the NOVA section above for the current demo.

# IMMUNE V13 · Should we pay this invoice again?

**[Start here](V13.md) · [36 Testnet receipts](docs/v13/TESTNET-EVIDENCE.md) · [Model benchmark](docs/v13/AI-BENCHMARK.md) · [90-second demo and judge Q&A](docs/v13/HACKATHON-QA.md)**

A new invoice number can hide work you already paid for. IMMUNE holds funds in a Soroban vault while guardians compare the request against prior payments. Before releasing XLM, the vault checks the latest payee, currency, budget and amount history.

**Stellar Testnet** · [`CCSPWUS35DMAP36M2ILQDPYDYCEGX6CW7KLKDSO755WEOUIFDBQZYU3R`](https://stellar.expert/explorer/testnet/contract/CCSPWUS35DMAP36M2ILQDPYDYCEGX6CW7KLKDSO755WEOUIFDBQZYU3R)

| Synthetic request | Qwen 3B and Llama 3B | Settlement |
|---|---|---|
| November hosting · 90,000 stroops | Both approve | [Paid](https://stellar.expert/explorer/testnet/tx/95be723fd6ea4ac40030497529f9a6ad2861ffaa8b49393e6cb28496941113e2) · rolling median falls from 100,000 to 99,000 |
| December spike · 124,500 | Both approve | [Policy held](https://stellar.expert/explorer/testnet/tx/8199e8472156c6b65a94d0d3985bd616c51ad948453fd9404c23914f414f5b81) · updated amount rule blocks payment |
| Reworded November charge · 90,000 | Both cite PAY-NOV-001 | [AI stopped](https://stellar.expert/explorer/testnet/tx/6700bca641d173f209a5b04c0e07f63d67fd916974df6844f1c78b11baf0cb56) · [award vetoed](https://stellar.expert/explorer/testnet/tx/bda5354c5246c9dc33f800edddde8ca6d9d81d3b5429015af6b3340e02a2820f) |
| December hosting · 90,000 | Both approve | [Paid](https://stellar.expert/explorer/testnet/tx/003c4243e54596c6aefc0d0f4c20ef4f029bb25db1f2fe6b7b95d4f935572736) · new billing cycle |
| Second November repeat · 90,000 | Both cite PAY-NOV-001 | [AI stopped](https://stellar.expert/explorer/testnet/tx/2743d1630ec9080f4bf32e5af6f6c294aa311957944873b66616f33b56de0f14) · [weighted award](https://stellar.expert/explorer/testnet/tx/aaa475bc04a209b85001ad344657e832000e39c046285b04fed3576d8d9bb0ae) |

**Two supplier payments totaling 180,000 test stroops.** Guardians collected 2,700 in premiums and 3,000 in screening credits. One operator ran both models. The relayer covered ballot fees. [Verify balances and network costs](docs/v13/TESTNET-EVIDENCE.md).

### Verify without a key

With Node 24+ and npm, start at the repository root.

```sh
cd live
npm ci --ignore-scripts
npm run build
node v13/audit.mjs --offline
node v13/audit.mjs
```

The second audit needs retained RPC history. [Manifest](live/site/thirteen.json) · [Optimized WASM](immune_v13.wasm) · [Trial](live/site/trial13.json) · [Archived XDR](live/site/archive13.json)

### Did the models help?

On 300 frozen English and Turkish test cases following 240 training and development cases, strong accounting rules reached 83.33% accuracy. Adding service embeddings and advance reconciliation reached 90.00%, with 30 more detections and ten more false holds. The two chat models added zero verified detections under the broader benchmark prompt. The narrow Testnet demonstration and this benchmark answer different questions.

At an assumed 0.1% residual loss rate, the best policy modeled **+$7.49 per passing invoice**. No customer savings have been measured. [Financial assumptions](docs/v13/FINANCIAL-VALUE.md) · [Trust limits](docs/v13/PRIVACY-AND-TRUST.md) · [Guardian economics](docs/v13/GUARDIAN-CONTRIBUTION.md) · [Handoff](HANDOFF.md)

### Release archive

The sections below preserve previous deployments and their original evidence. Use [V12](V12.md), [V11](V11.md) or [V10](live/v10/README.md) to reproduce a historical result.

---

# IMMUNE V12 · A payment vault that remembers what it paid

**DoraHacks · Stellar Hacks: Full Orbit** · [90-second demo plan](docs/DEMO.md) · [English / Türkçe guide](V12.md) · [All 29 receipts](docs/TESTNET-EVIDENCE.md)

Every signature was valid. The payment was still wrong. A supplier can bill twice for November hosting under two different invoice numbers. A treasury can approve both. IMMUNE checks the obligation while the funds are still in escrow.

One Soroban vault combines vendor history, spending limits and exam-qualified reviewers. A relayer submits their individual Ed25519 signatures together. At settlement, the vault checks the current policy even if every reviewer voted ALLOW. A STOP majority can hold an otherwise ordinary invoice for review. Only a successful payment updates vendor history and transfers XLM.

**Phase 8 Stellar Testnet vault** · [`CBVLJWCIP275OUEXEJJIURRWJWAOR4YSJL77KNCT3WSEOVRH5JNYL3SR`](https://stellar.expert/explorer/testnet/contract/CBVLJWCIP275OUEXEJJIURRWJWAOR4YSJL77KNCT3WSEOVRH5JNYL3SR)

[Optimized WASM](immune_v12.wasm) · 54,231 bytes · SHA-256 `f10798b25758c152519ebdf2e3df2443cb735f421ead7621e94397d9a68ba855`

## Four orders, one supplier payment

Synthetic ACME-CLOUD invoices, amounts in test stroops. Follow each result to Stellar Expert. A successful settlement transaction can return a hold without moving tokens.

| Order | Amount | Signed ballots | Settlement | What changed |
|---|---:|---|---|---|
| 0 · November | 90,000 | [2 ALLOW](https://stellar.expert/explorer/testnet/tx/3e7649ae4eae5aad9d1077fd1b6bb00c238a96224074bbd4a4a992c04961ee15) | [PAID · 1](https://stellar.expert/explorer/testnet/tx/65cd968ba9b52d1122860d63335f36c8f408065e454d65bfb03cb20688f4fe10) | Payee +90,000. Rolling median 100,000 → 99,000. Spent 90,000. |
| 1 · December | 124,500 | [2 ALLOW](https://stellar.expert/explorer/testnet/tx/427171e6fad647fcc640ee0e5848e35bb264656ff67d22183fa0f6267d89b7ae) | [POLICY_HELD · 7](https://stellar.expert/explorer/testnet/tx/3799d5cf8ed6be5c05594e6528f325cd36882b15e958a5dbed9271a7cd0a0d08) | The new median exposed an outlier. `policy_blocked=true`. No payment or premium. |
| 2 · November, new reference | 90,000 | [2 STOP](https://stellar.expert/explorer/testnet/tx/58182d0ab481a207b04414f19ad17d32d7075be4ca742ec43168032db8083d0b) | [AI_STOPPED · 2](https://stellar.expert/explorer/testnet/tx/5f9bc1c4725d15c0baab4f822b3d8f938c2a6e05dfc0744df1d5ed6a507c11b9) | [2,700 reserved](https://stellar.expert/explorer/testnet/tx/43e3eaf507495b367d92ee18156c7ac257fbb7c80d9678b2f760fa9fa06f757b), then [veto · 5](https://stellar.expert/explorer/testnet/tx/cf05060655f53229f3edde17dfa05f8100b0a74d9baf70be152c1e3279126885). Pool restored to 1,000,000 and prior award lock released. |
| 3 · November, another reference | 90,000 | [2 STOP](https://stellar.expert/explorer/testnet/tx/7a5a8b62e4273ea412e08a9e4c889555195c89fa34acfeb12a850399d69d3b21) | [AI_STOPPED · 2](https://stellar.expert/explorer/testnet/tx/8b218e1022b8ee44df040c88c8362b081050d20a6081cfac038fecb93779fd31) | [2,700 reserved against order 0 again](https://stellar.expert/explorer/testnet/tx/feec57ef40672014b22c4d836d5682692d979c5be60ca937179b0eccf80b2e7c). After 25 seconds, [A](https://stellar.expert/explorer/testnet/tx/cd511274167274b64d0c3a75320c981705215130126ee21f473e43b84bb86c75) and [B](https://stellar.expert/explorer/testnet/tx/2ca011675ced6871d3fcb37af6688f25ce9cf790c94aaad24f29962e8758ab8a) each received 1,350. |

[Trial](live/site/trial12.json) · [Manifest](live/site/twelve.json) · [Archive](live/site/archive12.json). The vault paid out 92,700. Final escrow and locked rewards were zero. Guardian off-chain ballot fees were **0 stroops**. The run cost 57,891,482 in network fees, including 55,808,282 for the WASM upload and 2,083,200 for the other 28 transactions.

## Run from a clean machine

Install Git, Node.js 24+ and npm. Use the submitted V12 revision. If you already have that checkout, start at `cd live` from its root.

```sh
git clone https://github.com/Foreveranka/immune-protocol.git
cd immune-protocol
if git show-ref --verify --quiet refs/remotes/origin/feat/v12-unified-protocol
then
  git switch feat/v12-unified-protocol
fi
cd live
npm ci --ignore-scripts
npm run build
node v12/audit.mjs --offline
node v12/benchmark.mjs --offline
```

The checkout must include `live/site/twelve.json` and `immune_v12.wasm`. Missing evidence fails the audit. Expect **29 tx verified** and an offline JSON report for 96 cases. No keys or model needed. For independent verification against current Testnet RPC, run `node v12/audit.mjs`. History can expire. The offline audit checks archive consistency only.

**Try a fresh vault** from the same `live/` directory with `IMMUNE_MODEL` unset.

```sh
node v12/playground.mjs --confirm
```

This sends Testnet transactions using new disposable accounts and Friendbot. Allow time for ledger closes and 25-second vote and veto windows. Verify your own run with `node v12/audit.mjs --offline --sandbox-dir "$HOME/.immune-v12/playground"`. See [V12](V12.md) for your own model, the participant CLI and all 15 MCP tools.

## What did context add?

On [96 synthetic cases](docs/AI-EVALUATION.md), deterministic rules found 24 of 48 intended holds with zero false holds. Extended accounting found 31 with three false holds. The hybrid found **45 with one false hold** (97.83% precision, 93.75% recall, 95.74% F1). These are offline, hand-written heuristics. The Testnet demonstration used scripted reviewers under common control. Neither experiment establishes live LLM performance, independent operators or customer savings.

[Contract](v12/src/lib.rs) · [Risk checks](v12/src/risk.rs) · [Architecture](docs/ARCHITECTURE.md) · [Trust model](docs/TRUST-MODEL.md) · [Economics](docs/ECONOMICS.md) · [Judge guide](docs/HACKATHON.md) · [Handoff](HANDOFF.md) · [Changelog](docs/CHANGELOG.md) · [Roadmap](docs/ROADMAP.md) · [Open issues](docs/REMAINING-ISSUES.md)

## Earlier releases

The web demos, video, contracts and operator instructions below belong to their respective releases. Use the V12 links above for this run. The historical V3 test log is absent from this checkout. See the [V3 test source](src/tests.rs).

---

# IMMUNE V11 · Permissionless AI Guardians on Stellar Testnet

[Mimari ve devir rehberi (TR)](HANDOFF.md) · [Live V11 guide](https://immune-guardian-stellar-v4.vercel.app/#mcp/guardian11)

[Join with your own model and verify the payouts](V11.md). V11 is a separate permissionless voting pilot using synthetic invoices. V10 remains the accounting and company memory demo.

# IMMUNE • A Soroban payment vault with memory

[Live product](https://immune-guardian-stellar-v4.vercel.app/) · [90-second demo](https://immune-guardian-stellar-v4.vercel.app/demo.mp4) · [Submission text](SUBMISSION.md) · [Operator guide](live/v10/README.md) · [Research and limits in Turkish](V10.md)

Select any of the three signed invoices and press **Verify on Stellar**. The browser checks the deployed code, payment policy, both book signatures, witness reports, guardian votes and transfer events against Stellar Testnet. No wallet is required. Archived checks remain available when RPC history expires. The live check explicitly reports unavailable evidence.

## Run locally

Use Node 24 or newer and Python 3. For the accounting adapter install Beancount 3.2.3 in a virtual environment. Start at repository root.

```sh
cd live
npm ci --ignore-scripts
sh build.sh
node v10/offline.mjs
node v10/audit.mjs
npm test
python3 -m http.server 7319 --bind 127.0.0.1 --directory site
```

Open http://127.0.0.1:7319. For a network-independent contract test at repository root run `cargo test --locked -p immune-v10`. The workspace check `sh verify.sh` also uses the wasm32v1-none Rust target, Stellar CLI and a byte comparison with supplied WASM binaries. The live tests require Testnet history. Scripts with demo signing keys are deployment fixtures and cannot be used to spend from the published vault. No secrets are included.

## Evidence

| Invoice | Requested XLM | Result | Testnet ledger |
|---|---|---|---|
| V10-001 | 0.00900 | Paid | [6465350](https://stellar.expert/explorer/testnet/tx/47af975d69003a318f907272ad454e1b145f6d2135fdc8ddac0970fba8715b81) |
| V10-002 | 0.01245 | Held, amount | [6465397](https://stellar.expert/explorer/testnet/tx/f98d46ddc8a69c6c841ffdca33743d358a0390eb6f740af93fe653d5a79da738) |
| V10-003 | 0.01000 | Held, payee | [6465398](https://stellar.expert/explorer/testnet/tx/e4eb1d50cd21a16dd0debc6d565a639eeed60ae826ff7f1bc051dd9fb1479382) |

[Manifest](live/site/ten.json) · [WASM](immune_v10.wasm) · [Payment contract](v10/src/lib.rs) · [Signed witness reports](live/site/ten-records.json) · [Accounting records](live/v10/trial.beancount)

Three Ubuntu VMs ran the same local Qwen model under one GitHub administrator. The demo books are synthetic. The policy checks enforced both holds. This prototype has no independent corporate custody, hardware attestation or production authorization.

## Earlier experiments

# IMMUNE V9 · İmza geçerli. Ödeme olağan mı?

[Canlı Testnet deneyi](https://immune-guardian-stellar-v4.vercel.app/#nine) · [Araştırma ve işlem kanıtları](V9.md) · [Guardian Kit ve MCP](live/README.md)

Çift imzalı üç sentetik faturadan biri ödendi. %85 tutar artışı ve yeni alıcı ayrı ayrı durduruldu. Üç tanık aynı bilgisayarda çalıştı. Dış kurum katılımı henüz doğrulanmadı. Yalnız Testnet için.

# IMMUNE V8 · İki talep, tek ödeme

[Canlı Testnet deneyi](https://immune-guardian-stellar-v4.vercel.app/#eight) · [Araştırma ve işlem kanıtları](V8.md) · [Operatör kurulumu ve MCP](live/README.md)

Aynı sentetik fatura için iki ödeme denendi. İlkinde 0,04 test XLM çıktı, ikincisinde kasa ödeme yapmadı. Üç tanık ayrı anahtarlarla aynı bilgisayarda çalıştı. Harici kurumlarla doğrulama yapılmadı. Sadece Stellar Testnet için.

# IMMUNE V7 · Sertifikalı kasa

[Canlı demo](https://immune-guardian-stellar-v4.vercel.app/#seven) · [Araştırma ve güven sınırları](V7.md) · [SDK ve MCP](live/README.md)

Bu Testnet sürümünde yerel Qwen ve ayrı tanık imzaları kullanılıyor. Sağlayıcı donanım kontrolü ayrı sınandı. Ana ağ için uygun değildir.

# IMMUNE V6 · Doğrulanabilir model ve V5 prim havuzu

[Canlı test](https://immune-guardian-stellar-v4.vercel.app/#verified) · [Prim incelemesi](https://immune-guardian-stellar-v4.vercel.app/#premium) · [Araştırma, teknik sınırlar ve doğrulama](V6.md) · [Guardian Kit](live/README.md)

Aşağıda önceki sürümlerin deneyleri yer alıyor. Güncel sınav ve prim akışı için V6 kılavuzunu kullan.

# IMMUNE v5 · Blind Challenge Arena

[Canlı Arena](https://immune-guardian-stellar-v4.vercel.app/#arena) · [Testnet kanıtları, güven sınırları ve operatör rehberi](V5.md) · [Katılımcı kiti](live/README.md)

# IMMUNE v4 · Guardian Lab

[Canlı Stellar Testnet demosu](https://immune-guardian-stellar-v4.vercel.app) · [Testnet kanıtları ve operatör akışı](V4.md) · [Python, TypeScript ve MCP](live/README.md)

# IMMUNE v3 · Korumalı kasa ve %3 prim

[V3 deneyleri](demo.html) · [Simülasyon, itibar ve kimlik](V3.md) · [Prim demosu](premium.html) · [Kasa oylaması](guardians.html) · [Araştırma ve doğrulama kılavuzu](RESEARCH.md) · [Testler](test.log)

Stellar Soroban için yerel prototip. İki sözleşme tek bir DAO'nun tek varlıklı, önceden fonlanmış kasasını ve ayrı ödül bütçesini yönetir. Aşağıdaki v3 HTML dosyaları çevrimdışı anlatımdır. Canlı Testnet sürümü yukarıdaki v4 bağlantısındadır. Gerçek varlık yatırmayın.

## Hızlı deneme

1. demo.html içinde 300.000 ve 600.000 emirlerini karşılaştır. “Primi ve itirazı dene” bağlantısını aç. Üç kez “Sonraki onay” seç. 6.000 ayrılır ve kasadan para çıkmaz.
2. İtiraz et ve iki ret seç. Rezerv 10.000’e döner. Asıl emir kapalı kalır.
3. Sıfırla, onayları tekrarla, itiraz süresini bitir ve payları öde. Eksik rezerv ve mükerrer olay örneklerini ayrıca dene.
4. Aynı işlemi yerel Soroban sanal makinesinde iki derlenmiş sözleşmeyle doğrulamak için aşağıdaki komutları kullan. Test kimlikleri ve yapay olay kullanılır.

```sh
rustup target add wasm32v1-none
./verify.sh
python3 lab/score.py lab/labels.json lab/predictions.json model-1
```

Python 3 ve Rust gerekir. verify.sh yerel deney verilerini yeniden oluşturur. Kendi modelinizin kayıtlarını farklı yolda saklayın. Örnekler [etiket dosyası](lab/labels.json) ve [kararlar](lab/predictions.json). Tarayıcı testi için yerel Playwright ve Chrome kurulu ortamda node check-demo.mjs çalıştırılabilir. Yeni sürümün kurucu ve veri yapıları v2 ile doğrudan uyumlu değildir.

WASM testi kökteki iki dosyayı yükler. Kod değiştiğinde önce derle ve tekrar kopyala. SDK 26.1.0. wasm_settlement için üç alıcıya 2.000’er birim ödenmesi, rezervin 4.000’e inmesi ve kasada 1.000.000 kalması beklenir. paired_transfer_and_paid_once izinli ve durdurulmuş iki sentetik yolu karşılaştırır.

## Sözleşme arayüzü

- [Kasa](src/lib.rs) sahibi, varlık, 16 farklı görevli adresi ve referans politika özetiyle kurulur. Sırayla 3 kayıtçı, 3 etiketçi, 2 simülasyon görevlisi, 5 inceleyici ve 3 itiraz üyesi atanır. enroll ile en çok 8 aday kaydedilir. Her emir için uygun beşli seçilir. Koltuk 0–2 yetki, 3–4 nakit akışı değerlendirir. Her iki grubun katıldığı aynı yönlü en az 3 oy gerekir. Üye yalnızca bir kez oy kullanır. Fon hareketi yetkisi kasa sahibindedir.
- [Rezerv](rewards/src/lib.rs) kasa adresi ve pozitif tavanla kurulur. Hakemler kasadan okunur. Her DAO tek resmî rezerv belirler. Üyelerin, kasa sahibinin ve koruyucuların adresleri ayrıdır. Kasa ve prim sözleşmesi aynı token ile ayrı ayrı fonlanır. Tavan token'ın en küçük birimindedir. Örnekteki değerler dolar değildir.
- queue alıcı ve tutarı belirler. İlk 300 saniyede review veya 32 bayt rapor referansıyla flag kullanılır. Rapor vermeden durdurmak mümkündür, fakat prim için durduranların tamamının ayrı raporu gerekir. İki grup koşulu nedeniyle bazı kararlarda dört koruyucu olabilir.
- 300. saniyeden 1800. saniyeye kadar sahibi settle çağırır. true para gönderildi, false fonlu bir ödeme girişimi durduruldu anlamına gelir. İzin eksikliği, geçersiz zaman veya tekrar çağrı hata verir. Eski execute yolu tutulan emirde kayıt bırakmaz. Yeni emir sıfırdan incelenir.
- commit ve attest ile iki simülasyon görevlisi raporlarını bağlar ve açar. matched geçerli olmalı. Emir süresi dolunca grade ile ayrıca 2/3 risk etiketi gerekir.
- Emir sona erdikten sonraki 7 günde submit iki farklı inceleyicinin yetkisini ister. Finding.credited durdurma bit maskesine tam eşit olmalı. Örneğin 0, 1, 3 için 11 kullanılır. Başvuru ve oy ayrı işlemlerdir. Başvuran iki inceleyici de oy kullanabilir.
- judge ile 7 gün içinde 3/5 onay Notice aşamasını açar. Üç ret dosyayı kapatır. Her üye aynı Finding ve kendi farklı görüş referansını yetkilendirir. Kabulde tavan ve serbest rezerv uygulanır. Pay başına bir alt birim kalmıyorsa prim reddedilir.
- Herkes 72 saat içinde challenge ile bir itiraz başlatabilir. appeal ile ayrı kurulun iki ret oyu primi düşürür. İki destek oyunda dahi itirazdan itibaren yedi gün beklenir. İnceleme veya itiraz eşiği dolmazsa prim reddedilir. İtiraz edilmeyen prim 72 saat sonunda kesinleşebilir.
- Süre dolunca herkes close çağırabilir. Otomatik zamanlayıcı yok. collect her hak sahibine yalnızca bir kez ve yalnızca kayıtlı adresine ödeme yapar. Kalan alt birimler küçük koltuk indeksinden başlanarak dağıtılır. Hakemler pay almaz. Reddedilen dosya aynı olay kimliğiyle yeniden açılamaz.

## Güven sınırları

Başvurular ayrılmış rezervi paylaşamaz. Ödeme emirleri ise kasadaki bakiyeyi önceden rezerve etmez. Dosyalar arası ekonomik çakışmayı kurul denetler. İki inceleyicinin geçersiz içerikli dosya sunarak bir olayı tüketmesi mümkündür. Dosya düzeltme, yönetici çekimi, tam kapasitede yeni üye ekleme, kayıp anahtar kurtarma, TTL bakımı ve rezervler arası tekil kayıt mekanizması yok. İki nakit akışı üyesi de yoksa kasa işlemez. Herkesin itiraz edebilmesi gecikme yaratabilir.

Sözleşme 32 baytlık referansların gerçekliğini, farklı kişileri, AI modelini veya önlenmiş zararın nedenselliğini otomatik doğrulamaz. Model tahminleri dosya üzerinden alınır. Canlı model bağlantısı ve tarihsel ledger yakalama hizmeti dahil değildir. İmzalı kurul beyanı güven varsayımıdır. Gerçek kullanım öncesinde [araştırmadaki](RESEARCH.md) kontrolleri ve bağımsız denetimi tamamlayın.

## V11 operator controls

Only the local Testnet operator uses these commands from live/. For an isolated deployment, use a fresh working copy, a separate home directory and fresh manifests. Never replace the published trial when generating a new one. Deploy from the root WASM with v11/setup.mjs and v11/deploy.mjs. The CLI requires the local role key matching site/eleven.json. The operator scripts and all keys are excluded from the public ZIP.

- Run `node v11/operator.mjs queue synthetic-0001 400000 0 --confirm` to open a new synthetic unpaid invoice. Use a unique synthetic reference every time. The last argument selects the public template in src/notes11.ts.
- Give guardians the returned ID and reference. After the 45-second window, use `node v11/operator.mjs settle ID --confirm`. This requires a transaction and has no automatic scheduler.
- Only for an independently reviewed duplicate, the bookkeeper can submit `node v11/operator.mjs assess REPORT.json --confirm`. Supply vault, payee, id, original, reference, paidReference, amount (stroop string), deductions (stroops), evidenceId and confirmDuplicate (true). Save the exact file for digest verification. The CLI verifies both references. The signer is responsible for the actual business evidence.
- The owner can run `node v11/operator.mjs veto ID --confirm` inside the 45-second review window. A guardian can claim after it closes. See V11.md for the public client.
