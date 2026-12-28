# V12 Stellar Testnet evidence

[Open the vault](https://stellar.expert/explorer/testnet/contract/CBVLJWCIP275OUEXEJJIURRWJWAOR4YSJL77KNCT3WSEOVRH5JNYL3SR) · [Manifest](../live/site/twelve.json) · [Trial](../live/site/trial12.json) · [XDR archive](../live/site/archive12.json) · [Verifier](../live/v12/audit.mjs)

| Identifier | Recorded value |
|---|---|
| Soroban vault | `CBVLJWCIP275OUEXEJJIURRWJWAOR4YSJL77KNCT3WSEOVRH5JNYL3SR` |
| Optimized [immune_v12.wasm](../immune_v12.wasm) | 54,231 bytes (about 53 KiB) |
| WASM SHA-256 | `f10798b25758c152519ebdf2e3df2443cb735f421ead7621e94397d9a68ba855` |
| Network and asset | Stellar Testnet, native XLM via the Stellar Asset Contract |
| Scope | 29 transactions, ledgers 6485650–6485690, including upload and deployment. Friendbot provisioning is outside this count. |
| owner | `GC5DV2OKQR7O3HNIG37XC5ATN2HLINVZ4YZ7EV5M2UDZIJAVCCSAI253` |
| book | `GDHZKM3I6A7PQWLRMZJC2RZXRAWHP74RV6B2X5KUU7ECHIH223QFEJFR` |
| payee | `GDFLWWXAD64GGR6K3XCYTAA44WV7NZ37GNWIQM3OUCZIFJOTSWHQNLPQ` |
| relayer | `GAZSO3XOZRL5NHMAT4O2GJGXF6Q7OWRXNLX56ICR2CRWMETDEP3CUKR3` |
| guardianA | `GCFPAH5LF7YCL64KIK5MCEBXVL4O7USFUHTJP43YOUPR5GAXQLL3A4VN` |
| guardianB | `GCUQLHQY25PB7K5G4WXR62ADMGATG3EO7X6KVBZVLJLJNAHOZVEWUNWX` |
| controlBad | `GCSFA2TCFZEEU3SUEKLZLYFWWSVY2Z2CXOVKTOTCMS7FRJ23ZJIXC5QK` |
| asset | `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` |
| vendorId | `f738f20479564a71674cdc7bceec13983fc2383a40a1b526cdc572badad6c3ee` |

## Verify without signing

Start at the root of the V12 checkout with Node 24+ and npm. Installation requires network access. The first audit then works offline. The second reads Testnet.

```sh
wc -c immune_v12.wasm
shasum -a 256 immune_v12.wasm
cd live
npm ci --ignore-scripts
npm run build
node v12/audit.mjs --offline
node v12/audit.mjs
```

Expect `29 tx verified. POLICY_HELD, veto unlock, 90000 paid, two 1350 rewards. Fees 57891482`. A missing manifest fails the audit. The verifier checks the local WASM, deployment parameters, envelope hashes and signatures, exam openings, individual ballot signatures, fees, invocation results, events, storage changes and balances. Live mode also checks the network, deployed code and successful ledger inclusion through RPC. Testnet resets and history retention can break the live check. Record that separately. An internally consistent archive cannot independently authenticate ledger inclusion.

## Transaction ledger

Amounts and charged fees are integer test stroops. Each full hash opens Stellar Expert. `null` denotes a void return. For `grade-*`, the table summarizes the returned Guardian struct by active flag and exam TP/TN. The full fields are in `tx[tag].receipt` in the trial. A dash means no token transfer event. Escrow and reservations are internal accounting.

| Tag | Ledger | Fee | Hash on Stellar Expert | Return | Token transfer |
|---|---:|---:|---|---|---|
| `upload` | 6485650 | 55,808,282 | [8f92c7c4ba2fcb320c7bdee1eeaa5a7d00c73438aa6031518e887989fe9df3d1](https://stellar.expert/explorer/testnet/tx/8f92c7c4ba2fcb320c7bdee1eeaa5a7d00c73438aa6031518e887989fe9df3d1) | `f10798b25758c152519ebdf2e3df2443cb735f421ead7621e94397d9a68ba855` | — |
| `deploy` | 6485651 | 129,020 | [f692f392f12193957f729878aea3502ed761406a4cbb0bc41dbc0edb501ad2f0](https://stellar.expert/explorer/testnet/tx/f692f392f12193957f729878aea3502ed761406a4cbb0bc41dbc0edb501ad2f0) | `CBVLJWCIP275OUEXEJJIURRWJWAOR4YSJL77KNCT3WSEOVRH5JNYL3SR` | — |
| `fund` | 6485652 | 149,409 | [51c331d1d05cec6817bee93a0336d1864119a11ae349debf4e153d7b61e52930](https://stellar.expert/explorer/testnet/tx/51c331d1d05cec6817bee93a0336d1864119a11ae349debf4e153d7b61e52930) | `null` | Owner → vault 6,000,000 |
| `vendor` | 6485653 | 116,443 | [a8b31353b1521935d1a2f5c5aa2c5b1b64ffbe4d30af71fb05fd8bbcab3acf14](https://stellar.expert/explorer/testnet/tx/a8b31353b1521935d1a2f5c5aa2c5b1b64ffbe4d30af71fb05fd8bbcab3acf14) | `null` | — |
| `epoch` | 6485654 | 61,619 | [5590c15d72c55368be5a9ced2c5ef6404e42fe372e9f3f467bad94ede3d477e1](https://stellar.expert/explorer/testnet/tx/5590c15d72c55368be5a9ced2c5ef6404e42fe372e9f3f467bad94ede3d477e1) | `0` | — |
| `commit-guardianA` | 6485655 | 68,008 | [796810dd6250716cb162be5ddd83f9692b410867485f4bbb7de75b963de766f0](https://stellar.expert/explorer/testnet/tx/796810dd6250716cb162be5ddd83f9692b410867485f4bbb7de75b963de766f0) | `null` | — |
| `commit-guardianB` | 6485655 | 68,008 | [fbdb21ca3edc7e67a452cd9add0637caecca985ac280e4ba4584753ccff426b1](https://stellar.expert/explorer/testnet/tx/fbdb21ca3edc7e67a452cd9add0637caecca985ac280e4ba4584753ccff426b1) | `null` | — |
| `commit-controlBad` | 6485655 | 68,008 | [0a7c3246ea547cda20bb5b7337791424158788ff70a94857ad79871d2d0fbe0b](https://stellar.expert/explorer/testnet/tx/0a7c3246ea547cda20bb5b7337791424158788ff70a94857ad79871d2d0fbe0b) | `null` | — |
| `reveal` | 6485656 | 5,174 | [ee9beafef156437e3553b01d41692693354e6066a1c4401177df13aa040c8467](https://stellar.expert/explorer/testnet/tx/ee9beafef156437e3553b01d41692693354e6066a1c4401177df13aa040c8467) | `null` | — |
| `grade-guardianA` | 6485657 | 81,543 | [53be353203c56af3da6758c432ac502a7844d3a7fdc1f489853394b14c939cea](https://stellar.expert/explorer/testnet/tx/53be353203c56af3da6758c432ac502a7844d3a7fdc1f489853394b14c939cea) | `Guardian true, TP 4, TN 4` | — |
| `grade-controlBad` | 6485657 | 5,418 | [2e8fa85196e1d90fbc9e3ee12c295f4e3915b17757845e73309941871d64aad7](https://stellar.expert/explorer/testnet/tx/2e8fa85196e1d90fbc9e3ee12c295f4e3915b17757845e73309941871d64aad7) | `Guardian false, TP 0, TN 4` | — |
| `grade-guardianB` | 6485657 | 81,543 | [76d847b074631f4d1ac266d68ed0d865d018158a49c410c8c4b16228dc436a41](https://stellar.expert/explorer/testnet/tx/76d847b074631f4d1ac266d68ed0d865d018158a49c410c8c4b16228dc436a41) | `Guardian true, TP 4, TN 4` | — |
| `queue0` | 6485658 | 167,193 | [073e6a9ff212fb19aeb35cae205bc470a55593001113e605172dd1f72ed75e2c](https://stellar.expert/explorer/testnet/tx/073e6a9ff212fb19aeb35cae205bc470a55593001113e605172dd1f72ed75e2c) | `0` | — |
| `bundle0` | 6485659 | 103,820 | [3e7649ae4eae5aad9d1077fd1b6bb00c238a96224074bbd4a4a992c04961ee15](https://stellar.expert/explorer/testnet/tx/3e7649ae4eae5aad9d1077fd1b6bb00c238a96224074bbd4a4a992c04961ee15) | `2` | — |
| `settle0` | 6485664 | 33,168 | [65cd968ba9b52d1122860d63335f36c8f408065e454d65bfb03cb20688f4fe10](https://stellar.expert/explorer/testnet/tx/65cd968ba9b52d1122860d63335f36c8f408065e454d65bfb03cb20688f4fe10) | `1` | Vault → payee 90,000 |
| `queue1` | 6485665 | 167,193 | [4ffc34965a7e99b961a6dceba554fd24ba8bc0028473b1b55222d35b106030a7](https://stellar.expert/explorer/testnet/tx/4ffc34965a7e99b961a6dceba554fd24ba8bc0028473b1b55222d35b106030a7) | `1` | — |
| `bundle1` | 6485666 | 103,820 | [427171e6fad647fcc640ee0e5848e35bb264656ff67d22183fa0f6267d89b7ae](https://stellar.expert/explorer/testnet/tx/427171e6fad647fcc640ee0e5848e35bb264656ff67d22183fa0f6267d89b7ae) | `2` | — |
| `queue2` | 6485667 | 167,193 | [33baca38fd773054be851cc0a2d3f306bbb4be42cdb20573fafde49590b88cf7](https://stellar.expert/explorer/testnet/tx/33baca38fd773054be851cc0a2d3f306bbb4be42cdb20573fafde49590b88cf7) | `2` | — |
| `bundle2` | 6485668 | 103,820 | [58182d0ab481a207b04414f19ad17d32d7075be4ca742ec43168032db8083d0b](https://stellar.expert/explorer/testnet/tx/58182d0ab481a207b04414f19ad17d32d7075be4ca742ec43168032db8083d0b) | `2` | — |
| `settle1` | 6485671 | 5,650 | [3799d5cf8ed6be5c05594e6528f325cd36882b15e958a5dbed9271a7cd0a0d08](https://stellar.expert/explorer/testnet/tx/3799d5cf8ed6be5c05594e6528f325cd36882b15e958a5dbed9271a7cd0a0d08) | `7` | — |
| `settle2` | 6485673 | 5,901 | [5f9bc1c4725d15c0baab4f822b3d8f938c2a6e05dfc0744df1d5ed6a507c11b9](https://stellar.expert/explorer/testnet/tx/5f9bc1c4725d15c0baab4f822b3d8f938c2a6e05dfc0744df1d5ed6a507c11b9) | `2` | — |
| `assess2` | 6485674 | 38,039 | [43e3eaf507495b367d92ee18156c7ac257fbb7c80d9678b2f760fa9fa06f757b](https://stellar.expert/explorer/testnet/tx/43e3eaf507495b367d92ee18156c7ac257fbb7c80d9678b2f760fa9fa06f757b) | `2700` | — |
| `veto` | 6485675 | 7,220 | [cf05060655f53229f3edde17dfa05f8100b0a74d9baf70be152c1e3279126885](https://stellar.expert/explorer/testnet/tx/cf05060655f53229f3edde17dfa05f8100b0a74d9baf70be152c1e3279126885) | `null` | — |
| `queue3` | 6485676 | 167,193 | [9d62400b3f46ccd46470b9cfe47029c0676ebf0fda8034f2586bb5092d950230](https://stellar.expert/explorer/testnet/tx/9d62400b3f46ccd46470b9cfe47029c0676ebf0fda8034f2586bb5092d950230) | `3` | — |
| `bundle3` | 6485677 | 103,820 | [7a5a8b62e4273ea412e08a9e4c889555195c89fa34acfeb12a850399d69d3b21](https://stellar.expert/explorer/testnet/tx/7a5a8b62e4273ea412e08a9e4c889555195c89fa34acfeb12a850399d69d3b21) | `2` | — |
| `settle3` | 6485682 | 5,901 | [8b218e1022b8ee44df040c88c8362b081050d20a6081cfac038fecb93779fd31](https://stellar.expert/explorer/testnet/tx/8b218e1022b8ee44df040c88c8362b081050d20a6081cfac038fecb93779fd31) | `2` | — |
| `assess3` | 6485683 | 38,039 | [feec57ef40672014b22c4d836d5682692d979c5be60ca937179b0eccf80b2e7c](https://stellar.expert/explorer/testnet/tx/feec57ef40672014b22c4d836d5682692d979c5be60ca937179b0eccf80b2e7c) | `2700` | — |
| `claim-guardianA` | 6485689 | 15,810 | [cd511274167274b64d0c3a75320c981705215130126ee21f473e43b84bb86c75](https://stellar.expert/explorer/testnet/tx/cd511274167274b64d0c3a75320c981705215130126ee21f473e43b84bb86c75) | `1350` | Vault → guardianA 1,350 |
| `claim-guardianB` | 6485690 | 15,227 | [2ca011675ced6871d3fcb37af6688f25ce9cf790c94aaad24f29962e8758ab8a](https://stellar.expert/explorer/testnet/tx/2ca011675ced6871d3fcb37af6688f25ce9cf790c94aaad24f29962e8758ab8a) | `1350` | Vault → guardianB 1,350 |

## Reconcile the cash

- The owner funded 5,000,000 for bills and 1,000,000 for premiums. Both guardians passed 4/4 positive and 4/4 negative cases. The always-ALLOW control missed all positives. Each bundle carried two signatures from different declared families.
- Order 0 paid 90,000 for November hosting. The rolling median moved from 100,000 to 99,000 and spent reached 90,000. Order 1 received **2/2 ALLOW** but `high=true` and `policy_blocked=true`. The 124,500 request failed the rolling test. Neither the payee nor either cap triggered the hold.
- Orders 2 and 3 used distinct references for the November obligation. Both settled to `AI_STOPPED` (2). The trial's `orders[].bill` contains settlement snapshots. Subsequent writes show `assess2` reserving 2,700 against `prior=0`, then `veto` setting state 5, restoring the pool to 1,000,000 and removing `Key::Award` for the paid reference. `assess3` succeeded against the same prior. After the 25-second veto period, each guardian received 1,350. The veto released a reward reservation. It never reopened the invoice or its consumed reference.

| Balance after qualification | Before orders | After claims | Change |
|---|---:|---:|---:|
| vault | 6,000,000 | 5,907,300 | -92,700 |
| payee | 100,000,000,000 | 100,000,090,000 | +90,000 |
| guardianA | 99,999,850,449 | 99,999,851,799 | +1,350 |
| guardianB | 99,999,850,449 | 99,999,851,799 | +1,350 |

Final `funds=4,910,000` + `pool=997,300` + `locked=0` + `escrow=0` = **5,907,300**. The vault outflow equals the payee transfer plus two rewards. The balance interval starts after qualification, so it excludes earlier guardian exam fees.

**Fees** total 57,891,482 stroops. The one-time WASM upload cost 55,808,282. The other 28 transactions cost 2,083,200 including deployment and setup. Guardians paid **0 stroops to sign off-chain Ed25519 ballots**. The relayer paid for bundle submissions, settlements and claims. These fees are separate from the token transfers.

## Earlier deployments

| Version | Records | Offline command from `live/` | Live RPC |
|---|---|---|---|
| V10 | [Vault manifest](../live/site/ten.json), [history](../live/site/history10.json), [records](../live/site/ten-records.json), [archive](../live/site/archive10.json) | `node v10/offline.mjs` | `node v10/audit.mjs` |
| V11 | [Vault manifest](../live/site/eleven.json), [26 transactions](../live/site/trial11.json), [14 sponsored-run transactions](../live/site/sponsored11.json), [archive](../live/site/archive11.json) | `node v11/audit.mjs --offline` | `node v11/audit.mjs` |

V11's 40 transactions exclude initial deployment and funding. See [measured costs](ECONOMICS.md) for the sponsor's share. Compare fees only after matching the operations counted.
