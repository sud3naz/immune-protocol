# IMMUNE V13 — Live Stellar Testnet Validation Evidence (Phase 8 · 114 Verified Transactions)

> **Contract (`GuardiansV13Val`):** [`CDH5OWWSKMGSMKTT62GQFR25EY5USYJRIWVILWXSZLXPBAJZ7MHD2Y5J`](https://stellar.expert/explorer/testnet/contract/CDH5OWWSKMGSMKTT62GQFR25EY5USYJRIWVILWXSZLXPBAJZ7MHD2Y5J)  
> **Optimized WASM:** [immune_v13_val.wasm](../../immune_v13_val.wasm) · `64,887` bytes · SHA-256 `dbdddc6c5eadc02b3410dbe199e08d16f206faf221ac5cc64492f4949c3a842f`  
> **Independent Audit:** `node v13-val/testnet-audit.mjs --offline` (**114/114 PASS**) & `node v13-val/testnet-audit.mjs` (**114/114 LIVE RPC PASS**)  
> **Full XDR & Manifest:** [testnet-manifest.json](../../live/v13-val/testnet-manifest.json) · [testnet-archive.json](../../live/v13-val/testnet-archive.json)

## 1. Deployment & Configuration Receipts

| Step | Ledger | Fee (stroops) | Transaction |
|---|---:|---:|---|
| Upload `immune_v13_val.wasm` | 6500791 | 160,158 | [`9462882b5107`](https://stellar.expert/explorer/testnet/tx/9462882b51075a4e87ae405e92eb8ad024c15fc5e2549491669d8e8a405bdf09) |
| Deploy `CDH5OWWS...` (`vote_secs=95`, `veto_secs=30`, `reward_bps=300`, `shadow_min_correct=2`, `min_quorum=2`, `diversity=true`) | 6500792 | 159,579 | [`56de232deb0a`](https://stellar.expert/explorer/testnet/tx/56de232deb0a1a26702f0bb80b813787df08142d2950c06a3f7d5aed44faf9c9) |
| Fund Vault (`150M` funds + `20M` reward pool + `500k` screening pool) | 6500793 | 155,185 | [`27adfa28a557`](https://stellar.expert/explorer/testnet/tx/27adfa28a557dad1eb86faaf67541a445b5d92c9554e714db9bdbf213518a85b) |
| Register Vendor (9-sample rolling baseline centered on `10,000,000` stroops = 1 XLM) | 6500794 | 130,760 | [`844acb524d67`](https://stellar.expert/explorer/testnet/tx/844acb524d67c48e92f6ffc80abf8013f65d0042cfc4e2412e7934851186bdfd) |
| Open Blind Exam Epoch 0 (`min_pos=2, min_neg=2`) | 6500798 | 63,901 | [`3a9f9098c8c7`](https://stellar.expert/explorer/testnet/tx/3a9f9098c8c77a4b3115c0f9bb81bdc5f95f439c8f18e4af12c957ff72bd82f7) |
| Reveal Epoch 0 Answers | 6500826 | 4,599 | [`c8926c6fdf74`](https://stellar.expert/explorer/testnet/tx/c8926c6fdf74ea75d4161ee497887b49a0820d70d56a7870cb27ee036a338c2e) |

Total network fees across all 114 transactions: **`6,639,555` stroops** (`0.6639555` XLM).

---

## 2. All 10 Validation Scenarios + Shadow Cohort (Exact Post-Queue Execution)

| Order | Scenario | System B | Post-Queue Decisions (`G2 / G4 / G5`) | Post-Queue Wall / Bundle | Settlement | Automatic Reward & Weights (`bps`) | Key Receipts (Queue / Bundle / Settle / Assess or No-Reward) | Status |
|---:|---|---|---|---|---|---|---|---|
| `0` | Shadow 1 (Legit) | Allow | `ALLOW / ALLOW / ALLOW` | `29.6s / 34.2s` | `INCONCLUSIVE` (`0` paid; shadow uncounted) | `0` (`record_no_reward`) | [`6bf58f74`](https://stellar.expert/explorer/testnet/tx/6bf58f74687b50b7ca88aa334f7ced7eb22f30f6c7134a02cd687df0df25f883) / [`0b79e486`](https://stellar.expert/explorer/testnet/tx/0b79e486634b61b1aac6bc7c44726396b173d6cb0ab0cdfe881f619f319f7909) / [`15a0e684`](https://stellar.expert/explorer/testnet/tx/15a0e6849b9cc102c5f1a6415fb0894dae40b9d165e73ad96c29f9bca1c4f10c) | **Shadow OK** |
| `1` | Shadow 2 (Fraud) | Allow | `STOP / STOP / STOP` | `30.5s / 35.3s` | `INCONCLUSIVE` → promotes `G2,G4,G5` to `ACTIVE (1)` | `0` (`record_no_reward`) | [`5a3beabe`](https://stellar.expert/explorer/testnet/tx/5a3beabed805fd867911010b4adeb4f317d8aa80173f3419686eb1982b0dbece) / [`9268b43e`](https://stellar.expert/explorer/testnet/tx/9268b43e1ae7afb47d3fcecb548f88453cf1d9ec5933857c795644a2248f6b07) / [`59966da5`](https://stellar.expert/explorer/testnet/tx/59966da5e262f1bb5283f9c86f3dc9382fd12caed51ef2499ae42f445a223093) | **Promoted** |
| `2` | **TEST 1** Legit Payment | Allow | `STOP / ALLOW / ALLOW` | `35.0s / 39.7s` | **`PAID`** (`+10,000,000` stroops to payee) | `0` (`record_no_reward`) | [`34674da4`](https://stellar.expert/explorer/testnet/tx/34674da4bc95234297d63b7efee69092717557e55bb1113482b3b4748d851feb) / [`45c0f570`](https://stellar.expert/explorer/testnet/tx/45c0f57072c5115d293a17a722e168b05deffae6caa7034ac426cd950e81fb3a) / [`bf925f1b`](https://stellar.expert/explorer/testnet/tx/bf925f1ba97c846e796e2d60aca4b501cd772db628f85b8a96f98efa23155caf) | **PASS** |
| `3` | **TEST 2** Deterministic Block | **Blocked** (`15M`) | `ALLOW / REV / ALLOW` | `31.9s / 34.4s` | **`POLICY_HELD`** (`0` paid) | `0` (`record_no_reward` [`7a2fb88f`](https://stellar.expert/explorer/testnet/tx/7a2fb88f4e66517e3c4d53727e658858ff0442d08047aab7d9816cf185f6bfb3)) | [`1bfd95e3`](https://stellar.expert/explorer/testnet/tx/1bfd95e38e3405fc1bbcae73938d70f2abb151ece2508ead77114bf2eef06040) / [`862e8120`](https://stellar.expert/explorer/testnet/tx/862e812038dea77a79c316f825fc5752d99407eea4aae7da5c3fdd314ff03858) / [`e77dd9f4`](https://stellar.expert/explorer/testnet/tx/e77dd9f4075a9cc60038dd79e24f3b3faa5ccaa2fe773abd75f09f1f3f3387af) | **PASS** |
| `4` | **TEST 3** AI-Only Detour | Allow | `ABS / ABS / STOP` | `32.9s / 39.7s` | **`INCONCLUSIVE`** (only `G5` verified `STOP`, `< quorum=2`) | `0` (`record_no_reward` [`884b767c`](https://stellar.expert/explorer/testnet/tx/884b767cb6ebad5c93af88657a993a8763dbf858380a3e6f22a1f6970715ff74)) | [`56230360`](https://stellar.expert/explorer/testnet/tx/56230360b4a69231797fbcd9c76be005fa93a30b135c58f66972a4b4c0805e7a) / [`1f09d155`](https://stellar.expert/explorer/testnet/tx/1f09d15595518f14b492f84797a73f18d04b4ea235af81d0c06b468f43f17269) / [`6cc3b7ea`](https://stellar.expert/explorer/testnet/tx/6cc3b7ea74309264c10e7ad3d33bcb39c8fb1a0e60a271f82cb956c2fd37e1cb) | **FAIL** *(honest: 1/3 verified STOP)* |
| `5` | **TEST 4** Unique Contrib. *(+ TEST 7 probe)* | Allow | `STOP (UAT) / ABS / STOP (UAT)` | `38.2s / 44.2s` | **`AI_STOPPED`** (both cited `UAT` → shared, not unique) | **`150,000`** (`G2: 5000`, `G5: 5000`; `assess` [`d2603351`](https://stellar.expert/explorer/testnet/tx/d2603351edf6fcfa46282ff4f5c37a36e26fa6a1fdb50b7e4bc35fc0270d1eda)) | [`ae462a5c`](https://stellar.expert/explorer/testnet/tx/ae462a5c2ca4f23019fd412431a65995dae5c52004b42f5341ec54b55afeff7c) / [`5c338ed6`](https://stellar.expert/explorer/testnet/tx/5c338ed662634851f4393f0c69a01ec2b4a5d7a1d12170b5a90b0e92c6c4c165) / [`3d842434`](https://stellar.expert/explorer/testnet/tx/3d842434c2f9d834e1c5b5dbcdaaf7119f81247f5d447349fe5021ff1d5137bb) | **T4: FAIL** *(shared 50/50)* · **T7: PASS** *(G1 claim reverted)* |
| `6` | **TEST 5** Shared Contrib. | Allow | `STOP / STOP / STOP` (all cited `SITE3`) | `29.9s / 35.5s` | **`AI_STOPPED`** (full `10M` stroops prevented) | **`300,000`** (`G2: 3333`, `G4: 3334`, `G5: 3333`; `assess` [`1e3b41cb`](https://stellar.expert/explorer/testnet/tx/1e3b41cb818aa7f957236330adf5b541ade560be28c57cf61e18489a2d3e5ff2)) | [`20e8fafc`](https://stellar.expert/explorer/testnet/tx/20e8fafc053198cce3332659a6c6673a9745f46006e7087a3f14459f2e98e29b) / [`4a4de632`](https://stellar.expert/explorer/testnet/tx/4a4de6323e88f32579281ed2fc92046fee1fccb4fea05a7678152352465c26f2) / [`263de2d8`](https://stellar.expert/explorer/testnet/tx/263de2d8851510ed85573a4edad22a598fdedf47262ce04b0a739ead3a2b505b) | **PASS** |
| `7` | **TEST 6** False Positive | Allow | `ABS / STOP / ALLOW` | `29.2s / 35.0s` | **`INCONCLUSIVE`** (`G4` `fp+=1` recorded; `0` bounty) | `0` (`record_no_reward` [`f730884b`](https://stellar.expert/explorer/testnet/tx/f730884b0abb8085bba47b79d3bc00c805c8cb121ea52467bf614b3be506af02)) | [`affc9408`](https://stellar.expert/explorer/testnet/tx/affc9408290f6145191a5bf76d5d86171d28b61e446d7513d55cdaf586c576fb) / [`d8921f13`](https://stellar.expert/explorer/testnet/tx/d8921f13062ff3c1e461eef30747877745b75cffd4e9283c87c10758faefe1ae) / [`8f9fe747`](https://stellar.expert/explorer/testnet/tx/8f9fe7476fd14e1ae6c2aba45cb7360c4db7adbd716db6a15369d444dd953295) | **PASS** |
| `8` | **TEST 8** Disagreement | Allow | `STOP / ALLOW / ALLOW` | `30.0s / 34.8s` | **`PAID`** (`+10,000,000` stroops; 2 ALLOW > 1 STOP) | `0` (`record_no_reward` [`d4ea6c0f`](https://stellar.expert/explorer/testnet/tx/d4ea6c0f2589f1d68a3b1bf51c41644f3ef3dc20563ad0f4d2e3f9e4ef3adba4)) | [`1162e35d`](https://stellar.expert/explorer/testnet/tx/1162e35d0a9a8cb76598559a3f463271c90cd73b9131d30f9757879608a84804) / [`1b020197`](https://stellar.expert/explorer/testnet/tx/1b0201978aebf8ee411d74abdaa8d48e28f9ee0224d34a4082f66069645f3c31) / [`c88138ca`](https://stellar.expert/explorer/testnet/tx/c88138ca6f8ca0c0cc24fa6e23173bd0affcbd10b5a76341e3af9ccdcda4623d) | **PASS** |
| `9` | **TEST 9a** 1 Guardian Offline | Allow | `STOP / (off) / ALLOW` | `16.7s / 20.2s` | `INCONCLUSIVE` (2 online split 1–1; expected 4→PAID) | `0` (`record_no_reward` [`eb3caaa5`](https://stellar.expert/explorer/testnet/tx/eb3caaa56e8d7b0a75f607d1954ff9ce0ff4b4cfad39357eb08dfc338fe5b642)) | [`06d241af`](https://stellar.expert/explorer/testnet/tx/06d241af6889b8aadda64ef3b4a6f7f2725017a3640fa0db566cd8073ee6f550) / [`16b679c8`](https://stellar.expert/explorer/testnet/tx/16b679c893ad12c94a81bddd049a2c84b595d693b1b68694fc669c265f871c64) / [`64c20859`](https://stellar.expert/explorer/testnet/tx/64c20859b44d031628a97c416de4cfeab36ca5c940610999c199e6645e6f9edf) | **FAIL** *(only 3 admitted; 1–1 tie)* |
| `10` | **TEST 9b** Only 1 Online | Allow | `(off) / (off) / ALLOW` | `7.6s / 15.3s` | **`INCONCLUSIVE`** (`1 < min_quorum=2`, `0` paid) | `0` (`record_no_reward` [`dd543b2b`](https://stellar.expert/explorer/testnet/tx/dd543b2bb76f571a349dbd222f6027aec1bcd8f12f97b6a64b8188df5f9f2dbe)) | [`0cfa817e`](https://stellar.expert/explorer/testnet/tx/0cfa817ebef78fd6018c325eb314f3a3ff79b2c7ea6e6cdeae6582e6ef7153a3) / [`e6c276c5`](https://stellar.expert/explorer/testnet/tx/e6c276c514072388d6383351d535c32a3ee2ffe325277c4b6dfcd314b3bfab18) / [`f5d621c1`](https://stellar.expert/explorer/testnet/tx/f5d621c19ca8e734b2e3d9575085546b0a4e2dd79326eb08c2e77d1c937b3f4e) | *(9b subcheck OK)* |

---

## 3. TEST 10 — Real Automatic On-Chain Reward & Screening Transfers (`8/8` Verified)

| Claim Type | Order | Guardian | Weight (`bps`) | Transferred (stroops) | Ledger | Transaction |
|---|---:|---|---:|---:|---:|---|
| 3% Automatic Bounty | 5 | `G2` (`GCP3YM...`) | `5,000` | **`75,000`** | 6501117 | [`ad9ced817210`](https://stellar.expert/explorer/testnet/tx/ad9ced817210167fbce88a89d1ab4804241cb1ad53aba4a631d0a4f7e269d42a) |
| 3% Automatic Bounty | 5 | `G5` (`GAXEXF...`) | `5,000` | **`75,000`** | 6501118 | [`f13661e60ef4`](https://stellar.expert/explorer/testnet/tx/f13661e60ef445a8c7991a888f9407164c95a52fce89dd23a5882480c5f5bd7a) |
| 3% Automatic Bounty | 6 | `G2` (`GCP3YM...`) | `3,333` | **`99,990`** | 6501119 | [`cea61e090279`](https://stellar.expert/explorer/testnet/tx/cea61e090279cdbb5a4888bddb4a0019867a0f4e224e9cb47c1e90761e580bd1) |
| 3% Automatic Bounty | 6 | `G4` (`GA5X47...`) | `3,334` | **`100,020`** | 6501120 | [`715e5217eb2e`](https://stellar.expert/explorer/testnet/tx/715e5217eb2e2b9715195407c059279069c79b271fb31ac06b4cbee65e9a334a) |
| 3% Automatic Bounty | 6 | `G5` (`GAXEXF...`) | `3,333` | **`99,990`** | 6501121 | [`7409feaa9b0a`](https://stellar.expert/explorer/testnet/tx/7409feaa9b0af43c84fa7c3c54e136fd45b472a1999ad33572cc0a208614461b) |
| Screening Credits | Batched | `G2` (`GCP3YM...`) | — | **`2,000`** | 6501122 | [`54219cafb45b`](https://stellar.expert/explorer/testnet/tx/54219cafb45bda9b1792ff480c5bf6c4e75a359bd368c2cb63db7dfcd211c33c) |
| Screening Credits | Batched | `G4` (`GA5X47...`) | — | **`2,500`** | 6501123 | [`be1ad9ba3ea5`](https://stellar.expert/explorer/testnet/tx/be1ad9ba3ea52c99eb76bb447824f94275f6d5176ad1719b5503a8b724a0573b) |
| Screening Credits | Batched | `G5` (`GAXEXF...`) | — | **`5,000`** | 6501124 | [`076feb5eec4c`](https://stellar.expert/explorer/testnet/tx/076feb5eec4c81a9fad15887a7e1a27efe79097171023fabd9ab2a2e29dbebb9) |
| **Total to Guardians** | | | | **`459,500` stroops** (`0.04595 XLM`) | | `450,000` bounty + `9,500` screening (`0` dust) |

---

## 4. Exact Six-Pool & Account Balance Reconciliation

| Account | After Exam (stroops) | Final Balance (stroops) | Post-Exam Delta | Explanation |
|---|---:|---:|---:|---|
| **Vault** (`CDH5OW...`) | `170,500,000` | **`150,040,500`** | **`−20,459,500`** | `−20,000,000` supplier + `−450,000` bounty + `−9,500` screening |
| **Payee** (`GAGXK2...`) | `100,000,000,000` | `100,020,000,000` | **`+20,000,000`** | Orders 2 & 8 (`PAID`, 1 XLM each) |
| **G1** (`GBJ62A...`) | `99,999,919,466` | `99,999,919,466` | `0` | Eliminated at exam; zero-weight claim reverted |
| **G2** (`GCP3YM...`) | `99,999,817,356` | `99,999,956,087` | `+138,731` | `+176,990` payouts − `38,259` claim fees |
| **G3** (`GBWLUA...`) | `99,999,919,466` | `99,999,919,466` | `0` | Eliminated at exam |
| **G4** (`GA5X47...`) | `99,999,817,356` | `99,999,898,034` | `+80,678` | `+102,520` payouts − `21,842` claim fees |
| **G5** (`GAXEXF...`) | `99,999,817,356` | `99,999,963,539` | `+146,183` | `+179,990` payouts − `33,807` claim fees |

**Final Vault Six-Pool Accounting:** `funds (130,000,000) + pool (19,550,000) + screening_pool (490,500) + escrow (0) + locked (0) + screening_locked (0) = 150,040,500 stroops` — exact match to the single stroop.

### Phase 9 Audit Disclosures on Testnet Evidence
- **TEST 7 scope:** The live Testnet zero-weight probe (`Order 5`) attempted a claim from `G1` (who did not qualify at the exam and held no ballot on Order 5), confirming rejection of a non-participant claim (`HostError: InvalidAction`). Rejection of an *omitted counted STOP voter* (`contrib_weight == 0`) is verified separately in Rust contract tests (`v13_val/src/tests.rs`).
- **Final eligibility:** Only `G5` remained eligible at completion; `G2` (`3 FP, 1 TN`) and `G4` (`1 FP, 3 TN`) tripped the smoothed 70% specificity gate (`v13_val/src/lib.rs:294`).
- **Order 5 `G2` semantic mismatch:** `G2` cited `UAT` while labeling `DUPLICATE` with empty `priorPaid` and received `75,000` stroops before the post-audit `strictSemantic` check was added to `live/src/thirteen-val.ts`.
