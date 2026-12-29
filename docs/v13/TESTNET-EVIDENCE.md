# Stellar Testnet · All 36 V13 receipts

[V13 guide](../../V13.md) · [Manifest](../../live/site/thirteen.json) · [Trial and inferences](../../live/site/trial13.json) · [Archived XDR](../../live/site/archive13.json) · [Audit source](../../live/v13/audit.mjs)

**Vault** [`CCSPWUS35DMAP36M2ILQDPYDYCEGX6CW7KLKDSO755WEOUIFDBQZYU3R`](https://stellar.expert/explorer/testnet/contract/CCSPWUS35DMAP36M2ILQDPYDYCEGX6CW7KLKDSO755WEOUIFDBQZYU3R)

**Native asset contract** `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`

[Optimized WASM](../../immune_v13.wasm) · 61,287 bytes (59.85 KiB) · SHA-256 `0a87725b7bf9aef2ab3df519eaedda6907c90964da52bd6010006d750009b5a5`

## Five orders, two payments

The trial records `real-local-llm`. Qwen2.5-3B-Instruct and Llama-3.2-3B-Instruct supplied both ballots on every order. Nomic measured similarity separately. The trial reports raw model output. The ledger authenticates signed findings. One operator ran every role.

**Inference timing disclosure (`live/v13/playground.mjs:468`).** In the playground runner, both local 3B models complete inference (~1.8–2.9 s each) **before** `queue()` opens each 25-second voting window. The on-chain timestamps therefore prove timely relayed signature submission inside the window, not end-to-end LLM inference executed inside those 25 seconds.

| Order and reference | Test stroops | Both models | Policy permits | Settlement and follow-through |
|---|---:|---|---|---|
| 0 · PAY-NOV-001 | 90,000 | ALLOW | Yes | PAID (1). Rolling median 100,000 → 99,000. Both outcomes accrue screening credit. |
| 1 · CAP-DEC-002 | 124,500 | ALLOW | No | POLICY_HELD (7). Rolling outlier. Zero transferred to payee. |
| 2 · HOST-NOV-003 | 90,000 | STOP | Yes | AI_STOPPED (2). Both cite PAY-NOV-001. Assessment reserves 2,700. Veto restores the pool to 1,000,000 and releases the prior lock. |
| 3 · PAY-DEC-004 | 90,000 | ALLOW | Yes | PAID (1). Same vendor and amount, new billing month. Both outcomes earn screening credit. |
| 4 · HOST-NOV-005 | 90,000 | STOP | Yes | AI_STOPPED (2). Both cite PAY-NOV-001. Assessment can again use prior 0. Claims finalize the award. |

The order snapshots show settlement states. Use the later XDR for reservations, veto and claims. Orders 1 and 2 overlap. The prior is a paid order ID, separate from the new invoice reference.

## Reconcile principal and pools

Balance snapshots begin after qualification. Positive recipient deltas exclude enrollment costs. Amounts below are test stroops.

| Account | Before | After | Change |
|---|---:|---:|---:|
| vault | 6,010,000 | 5,824,300 | -185,700 |
| payee | 100,000,000,000 | 100,000,180,000 | +180,000 |
| guardianA | 99,999,797,330 | 99,999,800,450 | +3,120 |
| guardianB | 99,999,797,330 | 99,999,799,910 | +2,580 |

The vault paid 180,000 to the supplier, 1,620 and 1,080 in premium at bookkeeper weights 6,000/4,000, and 1,500 per guardian in batched screening credits. Each guardian earned 500 on orders 0, 3 and 4. Final funds 4,820,000 plus premium pool 997,300 plus screening pool 7,000 equal 5,824,300. Escrow, premium locked and screening locked all ended at zero.

## Network fees

The upload cost **71,558,388**. The other 35 transactions, including deployment and qualification, cost **3,253,148**. Total **74,811,536 stroops**. The relayer paid **930,106** across five bundles submitted through `submit_findings_bundle`. Guardians paid **zero ballot fees**, but each spent 202,670 on exam commitment and grading. Their trial credits alone would not recover that cost. Fees came from transaction accounts outside the vault reconciliation.

## Model file SHA-256

- `qwen2.5-3b-instruct-q4_k_m.gguf` · `626b4a6678b86442240e33df819e00132d3ba7dddfe1cdc4fbb18e0a9615c62d`
- `Llama-3.2-3B-Instruct-Q4_K_M.gguf` · `6c1a2b41161032677be168d354123594c0e6e67d2b9227c84f296ad037c728ff`
- `nomic-embed-text-v1.5.Q4_K_M.gguf` · `d4e388894e09cf3816e8b0896d81d265b55e7a9fff9ab03fe8bf4ef5e11295ac`

## Receipt index

The label is the key in `trial13.json → tx`. Open the transaction hash in Stellar Expert or look up the full hash in the archive. For settlement, inspect the return code and token movements even when the invocation succeeded.

| Trial key | Ledger | Fee payer | Fee in stroops | Transaction |
|---|---:|---|---:|---|
| upload | 6498238 | owner | 71,558,388 | [`7b77cdbf9452`](https://stellar.expert/explorer/testnet/tx/7b77cdbf94523ebe825f22d73e03dd7af004704a25be085b8047d0dbbd71cde3) |
| deploy | 6498239 | owner | 177,876 | [`77be972899ee`](https://stellar.expert/explorer/testnet/tx/77be972899eeb0d69bdfdc306c1fc76f418b5f654e366d80cec4e43dd5497a38) |
| fund | 6498240 | owner | 172,543 | [`617373593543`](https://stellar.expert/explorer/testnet/tx/61737359354324c13d586c7973acf85cfa80048e8de40ef140eae0bc1dbca2bc) |
| vendor | 6498241 | owner | 145,506 | [`7bfe340c607a`](https://stellar.expert/explorer/testnet/tx/7bfe340c607aa6194fbf6af5b69c702d77f118b88bcf897b2ba130c549a71682) |
| epoch | 6498242 | owner | 70,661 | [`b9b96c81dd31`](https://stellar.expert/explorer/testnet/tx/b9b96c81dd31aa227fb0832aeef9313fd41560178389ff8eef2428018fdc9ba5) |
| commit-guardianB | 6498243 | guardianB | 82,909 | [`5b64e91cc4e1`](https://stellar.expert/explorer/testnet/tx/5b64e91cc4e14e5438ef5c46fdd97b0c93658d65943a1100943653bf21c88605) |
| commit-guardianA | 6498243 | guardianA | 82,909 | [`f9b0d77b1c25`](https://stellar.expert/explorer/testnet/tx/f9b0d77b1c25cb80c01fcd952e7e7c7adccecfbee1145fad020dd1662ca3ff39) |
| reveal | 6498244 | owner | 4,669 | [`c2093ab4c322`](https://stellar.expert/explorer/testnet/tx/c2093ab4c32235d4e9fd954cdbef467339573cd65aa83849ebc25bd662ca4e0f) |
| grade-guardianA | 6498245 | guardianA | 119,761 | [`c4f0c8558e76`](https://stellar.expert/explorer/testnet/tx/c4f0c8558e764626005a7e90765fcf77868d7cd7781d87922156fcecbf3b557c) |
| grade-guardianB | 6498245 | guardianB | 119,761 | [`798095f83019`](https://stellar.expert/explorer/testnet/tx/798095f830190058c832199d95bdfffd94a9997f4ce96dc0c8575510384fa5c1) |
| queue0 | 6498247 | owner | 214,148 | [`ffcf6badeb3f`](https://stellar.expert/explorer/testnet/tx/ffcf6badeb3f865ad772abede24510c60c0685855c3d626ac45f967c03dac099) |
| bundle0 | 6498248 | relayer | 186,020 | [`20c7e7820a6d`](https://stellar.expert/explorer/testnet/tx/20c7e7820a6db7780c465cd4367dd2cb4df65183588531517a061d5999c37299) |
| settle0 | 6498253 | relayer | 36,401 | [`95be723fd6ea`](https://stellar.expert/explorer/testnet/tx/95be723fd6ea4ac40030497529f9a6ad2861ffaa8b49393e6cb28496941113e2) |
| outcome0-guardianA | 6498254 | book | 7,768 | [`b1de7dd69704`](https://stellar.expert/explorer/testnet/tx/b1de7dd69704704aba82a49f705067627165fbda666501f95faf528b1e663ae1) |
| outcome0-guardianB | 6498255 | book | 7,768 | [`3a1c702681b6`](https://stellar.expert/explorer/testnet/tx/3a1c702681b69997a68596912c95133fedf3dc64bd4c7a5af261c0161f21e357) |
| queue1 | 6498257 | owner | 214,148 | [`8384f487c3ca`](https://stellar.expert/explorer/testnet/tx/8384f487c3ca8ffa0343a4f4cdc4dec5e74636488a1c84d90747a713ab61fb7f) |
| bundle1 | 6498258 | relayer | 186,020 | [`2de6090b9a07`](https://stellar.expert/explorer/testnet/tx/2de6090b9a075b4f21a3ecc6252d803f5da900462ee8f9517538cfd0e37596e3) |
| queue2 | 6498260 | owner | 214,148 | [`b661d3fe656b`](https://stellar.expert/explorer/testnet/tx/b661d3fe656b22dbe148ad08bcc283068b7245798d612e8e6bffb7f6830f02d4) |
| bundle2 | 6498261 | relayer | 186,023 | [`1cd6642d6892`](https://stellar.expert/explorer/testnet/tx/1cd6642d689265c11785db4deea53d7bdcf1927c98e7ec376b327eced1eeb77d) |
| settle1 | 6498263 | relayer | 5,801 | [`8199e8472156`](https://stellar.expert/explorer/testnet/tx/8199e8472156c6b65a94d0d3985bd616c51ad948453fd9404c23914f414f5b81) |
| settle2 | 6498266 | relayer | 6,053 | [`6700bca641d1`](https://stellar.expert/explorer/testnet/tx/6700bca641d173f209a5b04c0e07f63d67fd916974df6844f1c78b11baf0cb56) |
| queue3 | 6498268 | owner | 214,148 | [`2387dfa01102`](https://stellar.expert/explorer/testnet/tx/2387dfa011023b061bd2b9920dd283cc7cbd2e52ba07233257c498ab69e2c824) |
| bundle3 | 6498269 | relayer | 186,020 | [`f19f55fc55cc`](https://stellar.expert/explorer/testnet/tx/f19f55fc55cc995d4b705ed95e3314b7d87bf7c93733a371bfe8f04a868178b6) |
| settle3 | 6498274 | relayer | 36,401 | [`003c4243e545`](https://stellar.expert/explorer/testnet/tx/003c4243e54596c6aefc0d0f4c20ef4f029bb25db1f2fe6b7b95d4f935572736) |
| outcome3-guardianA | 6498275 | book | 7,768 | [`c495fd2ca4e3`](https://stellar.expert/explorer/testnet/tx/c495fd2ca4e3cddcd0660545b23353b63aec095d5dfbaf4eab2a5e863a90a25f) |
| outcome3-guardianB | 6498276 | book | 7,768 | [`3f99302a464c`](https://stellar.expert/explorer/testnet/tx/3f99302a464c2eaf935cc435a789040763881425882956b3080b8a85c4385637) |
| assess2 | 6498277 | book | 47,507 | [`e0d86ba91efc`](https://stellar.expert/explorer/testnet/tx/e0d86ba91efc0a32389f54df323d27460f92af73f38adb34031e681b55ab6c4e) |
| veto | 6498278 | owner | 7,373 | [`bda5354c5246`](https://stellar.expert/explorer/testnet/tx/bda5354c5246c9dc33f800edddde8ca6d9d81d3b5429015af6b3340e02a2820f) |
| queue4 | 6498280 | owner | 214,148 | [`e70a373b88df`](https://stellar.expert/explorer/testnet/tx/e70a373b88dfd0d5a75a6a501d26f5dee891b60e946abee55b44947b8d23777c) |
| bundle4 | 6498281 | relayer | 186,023 | [`deb9006f22f5`](https://stellar.expert/explorer/testnet/tx/deb9006f22f58da65e1cbd934de37151ded7a0792064cefd9b7389fb0960622f) |
| settle4 | 6498286 | relayer | 6,053 | [`2743d1630ec9`](https://stellar.expert/explorer/testnet/tx/2743d1630ec9080f4bf32e5af6f6c294aa311957944873b66616f33b56de0f14) |
| assess4 | 6498287 | book | 47,508 | [`aaa475bc04a2`](https://stellar.expert/explorer/testnet/tx/aaa475bc04a209b85001ad344657e832000e39c046285b04fed3576d8d9bb0ae) |
| claim-guardianA | 6498294 | relayer | 16,234 | [`0eef6af7d92b`](https://stellar.expert/explorer/testnet/tx/0eef6af7d92b90b82b3d06cb95f60f6285cd73e2bdffe56661ab57185848847a) |
| claim-guardianB | 6498295 | relayer | 15,556 | [`2f072d5350cf`](https://stellar.expert/explorer/testnet/tx/2f072d5350cf8d03e0e71f39fe05b2a412a0ae0d4761f86cc6996eb3abe77058) |
| screening-guardianA | 6498296 | relayer | 9,874 | [`13cf120c4161`](https://stellar.expert/explorer/testnet/tx/13cf120c4161393f4849edae41429a59eefbf2d04a78f0ee911523474366318e) |
| screening-guardianB | 6498297 | relayer | 9,874 | [`21c37d56c202`](https://stellar.expert/explorer/testnet/tx/21c37d56c202c1652bce91003b42fb391d381c4c07f0bae9da0e93f26a90fac6) |

## Verify independently

After the [clean setup](../../V13.md), run both commands from `live/`.

```sh
node v13/audit.mjs --offline
node v13/audit.mjs
```

The offline audit checks the published scenario, signatures, state transitions, fees and balances against archived records. It cannot independently authenticate archived ledger metadata. Both modes passed at capture. Online verification additionally checks live RPC and deployed code. Testnet history can expire. Treat unavailable history separately from archive consistency. Neither mode proves inference execution or real-world losses.
