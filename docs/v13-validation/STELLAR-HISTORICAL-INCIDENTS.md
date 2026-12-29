# Stellar Historical Financial Losses — Verified Dossier (2014–2026)

> **Research cutoff:** 29 December 2026 · **Methodology:** Defensive public-source verification only (official postmortems, Stellar Core release notes, SDF publications, security firm analyses, and independent Stellar Horizon / historical ledger XDR decoding). Unverified reports and ecosystem patterns are strictly separated from verified dated incidents.

## Executive Summary

Across the 2014–2026 public record for Stellar and Soroban, we independently verified:

- **9 distinct dated financial-loss incidents** (`S01`–`S09`) involving Stellar assets or applications
- **2 separately documented protocol-level events** (`P01`: 2017 Stellar Core `MergeOPFrame` inflation; `P02`: 2018 SDEX dust-trade rounding shortfall)
- **8 documented ecosystem threat patterns / unverified reports** (`E01`–`E08`) explicitly excluded from the verified loss count (including two community reports whose linked transactions turned out on XDR inspection to be 0.001 XLM and 0.5 XLM return-request messages rather than the original theft transfers)

### Honest IMMUNE Intervention Classification

| Category | Definition | Verified Incidents (S01–S09) | Protocol Events (P01–P02) |
|---|---|---:|---:|
| **A** | Current IMMUNE vault could directly intervene | **0** | 0 |
| **B** | IMMUNE could have intervened if integrated beforehand as payment/release vault | **1** (`S09` VELO bridge) | 0 |
| **C** | IMMUNE could issue a pre-signing risk warning, but lacks execution blocking authority | **1** (`S04` Fake staking / Ledger) | 0 |
| **D** | Outside IMMUNE's payment-vault prevention authority | **7** (`S01`, `S02`, `S03`, `S05`, `S06`, `S07`, `S08`) | 2 (`P01`, `P02`) |
| **E** | Insufficient public data to decide | **0** (excluded reports tracked separately) | 0 |
| **Total** | | **9** | **2** |

**Conservative demonstrated historical IMMUNE savings:** **$0**. None of these historical entities deployed IMMUNE, and most major losses on Stellar (exchange hot-wallet compromises, Soroban lending oracle manipulation, AMM same-token reserve drift, DNS key-harvesting, and protocol bugs) occurred outside a corporate payment vault's custody boundary. Conditional counterfactual prevention is therefore evaluated strictly for `S09` (Category B) and warning-only exposure for `S04` (Category C), never conflated with realized savings.

---

## 1. Verified Dated Financial-Loss Register (`S01`–`S09`)

| ID | Incident | Date | Layer | Verified Exposure / Gross Loss | Asset | IMMUNE Cat. | Evidence Quality |
|---|---|---|---|---|---|---:|---|
| `S01` | Justcoin partial-payment accounting exploit | 2014-10-08 | Anchor / exchange accounting | Reported ~54,000,000 STR (+ 32M XRP) | STR | **D** | Medium |
| `S02` | BlackWallet DNS hijack | 2018-01-13 | Web wallet & hosting | ~669,920 XLM (~$400,192 at time) | XLM | **D** | High |
| `S03` | KuCoin hot-wallet compromise | 2020-09-25 UTC | Exchange custody | 9,588,383 XLM reported (9,564,476 XLM verified across 3 txs) + secured VELO | XLM | **D** | High |
| `S04` | Fake Stellar staking & Ledger `CreateAccount` signing | 2021-02-24 UTC | User wallet / transaction signing | **46,389.0651123 XLM** (verified ledger 34,140,522) | XLM | **C** | Medium overall / High on-chain |
| `S05` | CoinEx hot-wallet compromise | 2023-09-12 UTC | Exchange custody | **4,321,978 XLM** (~$519,043; verified ledger 48,079,442) | XLM | **D** | High |
| `S06` | YieldBlox DAO Pool on Blend V2 | 2026-02-22 UTC | Soroban lending & oracle | ~61,249,278.31 XLM + 1,000,196.70 USDC (~$10.2M gross; 48.07M XLM quarantined) | XLM, USDC | **D** | High |
| `S07` | CometDEX `BLND-USDC` pool accounting exploit | 2026-08-25 UTC | Soroban AMM | **717,518.92 USDC** net extracted (747,800.92 out vs 30,282 seed) | USDC | **D** | High |
| `S08` | Bidali corporate wallet-reserve abuse | 2026-10-17–22 | Corporate wallet onboarding | ~987 XLM (~$180) + $45 gift cards | XLM | **D** | High |
| `S09` | VELO bridge partner unauthorized releases | 2026-12-17 UTC | Bridge treasury & release verification | **829,213,668 VELO** across 95 verified txs (~$1.7M pre-sale / ~$372k XLM proceeds) | VELO | **B** | High on-chain / Medium root cause |

> *Note:* Incident amounts use native accounting units and distinct valuation dates/recovery states; they must **not** be summed into a single headline net-loss dollar figure.

---

## 2. Detailed Incident Dossiers

### `S01` — Justcoin Partial-Payment Accounting Exploit (2014-10-08)
- **Layer:** Legacy Stellar anchor & exchange deposit accounting (Application)
- **Verified loss:** Reported ~54M STR (plus 32M XRP); Stellar-only USD valuation and net recovery unverified.
- **Pre-incident observables:** Transaction flagged `partial_payment=true`; actual delivered amount differed from declared send amount; deposit credit engine could compare delivered vs declared before crediting withdrawable balance.
- **Post-incident facts (hidden in counterfactuals):** Attacker identity, depleted hot wallet, withdrawal freeze, SDF removal of legacy partial-payment behavior.
- **Decision point & IMMUNE scope:** Deposit reconciliation before creating internal customer credit. Outside IMMUNE V13 outbound payment vault (**Category D**). Conservative preventable loss via V13: `0 STR`.
- **Sources:** [SDF — Removal of Partial Payments](https://stellar.org/blog/developers/removal-of-partial-payments), [Cointelegraph](https://cointelegraph.com/news/stellar-and-ripple-hacked-justcoin-to-the-rescue), [Finance Magnates](https://www.financemagnates.com/cryptocurrency/exchange/justcoin-shutting-down-today-cites-bank-account-closure-weeks-after-300k-goxing/).

### `S02` — BlackWallet DNS Hijack (2018-01-13)
- **Layer:** Web wallet frontend & hosting DNS (Application)
- **Verified loss:** ~669,920 XLM (~$400,192 USD at the time); attacker collection address `GBH4TZYZ4IRCPO44CBOLFUHULU2WGALXTAVESQA6432MBJMABBB4GIYI`.
- **Pre-incident observables:** Web wallet accepting raw Stellar secret keys; sudden DNS/hosting switch and altered served script during compromise window.
- **Post-incident facts (hidden):** Attacker address label, 20 XLM drain threshold script, Bittrex routing, final aggregate collected.
- **Decision point & IMMUNE scope:** Credential entry into compromised web UI. Once a user enters a raw secret key, transactions can be signed directly without a vault (**Category D**). Conservative preventable loss via V13: `0 XLM`.
- **Sources:** [BleepingComputer](https://www.bleepingcomputer.com/news/security/hackers-hijack-dns-server-of-blackwallet-to-steal-400-000/), [Bitcoin Magazine](https://bitcoinmagazine.com/business/blackwallet-hacked-warns-stellar-community-not-log-site), [Stellar Expert Account](https://stellar.expert/explorer/public/account/GBH4TZYZ4IRCPO44CBOLFUHULU2WGALXTAVESQA6432MBJMABBB4GIYI).

### `S03` — KuCoin Hot-Wallet Compromise (2020-09-25 UTC)
- **Layer:** Centralized exchange custody (Application)
- **Verified loss:** 9,588,383 XLM reported stolen; independently decoded **9,564,476 XLM** across three successful transactions to `GBM3PJWNB5VKNOFXCDTTNXPMUNBMYTLAAPYDIIKLHUGMKX7ZGN2FNGFU`:
  - `19:04:41 UTC` — `8,371,335 XLM` ([`19fb5fd4`](https://stellar.expert/explorer/public/tx/19fb5fd4c3e9afccb760fe618e0d9b62e2c59073710929e43190e5c81f06d9c5))
  - `19:06:00 UTC` — `291,738 XLM` ([`010fa93c`](https://stellar.expert/explorer/public/tx/010fa93ca8b8097f1aa7ba6ac12ae16790e9fec298540ad097686045bcc299e0))
  - `19:06:31 UTC` — `901,403 XLM` ([`12d8df32`](https://stellar.expert/explorer/public/tx/12d8df32990454beec5fc89607d9c080361bcee59861bf916c3294311396d87c))
  - Residual 23,907 XLM gap unreconciled; ~122M VELO secured via token swap.
- **Pre-incident observables:** For the Stellar withdrawals specifically, KuCoin recorded an abnormal ETH outflow alert at **18:51 UTC** (13 minutes 41 seconds *before* the first XLM outflow).
- **Post-incident facts (hidden):** Confirmed hot-wallet key theft, attacker address labels, multichain aggregate, insurance recovery.
- **Decision point & IMMUNE scope:** Compromised hot-wallet signing key directly originating transfers outside V13 custody (**Category D**). Conservative preventable loss via V13: `0 XLM`.
- **Sources:** [KuCoin Update](https://www.kucoin.com/announcement/the-latest-updates-about-the-kucoin-security-incident), [KuCoin CEO Timeline](https://www.kucoin.com/news/en-kucoin-ceo-livestream-recap-latest-updates-about-security-incident), [Hacken Research](https://hacken.io/insights/kucoin-september-2020-hack-hacken-research/).

### `S04` — Fake Stellar Staking & Ledger Authorization (2021-02-24 UTC)
- **Layer:** User wallet / transaction-intent signing (Application)
- **Verified loss:** **46,389.0651123 XLM**, independently verified on Ledger `34,140,522` ([`187ee485`](https://stellar.expert/explorer/public/tx/187ee485bf829ed7c9f3a1fecd89b4d147e126c6bc1c1d9c2d106952584f9a0f)).
- **Pre-incident observables:** Victim's declared purpose was activating Stellar staking via a lookalike domain, whereas the proposed XDR operation was `CreateAccount` funding an unrelated new external Stellar address with `46,389.0651123 XLM`.
- **Post-incident facts (hidden):** Victim loss post, confirmed ledger execution, attacker address tagging.
- **Decision point & IMMUNE scope:** Immediately before hardware-wallet signing. IMMUNE has no custody authority over a user's personal Ledger, but a pre-signing guardian reviewer could emit a high-confidence intent-mismatch warning (**Category C**). Conservative enforceable prevention: `0 XLM` (conditional warning exposure: `46,389.0651123 XLM`).
- **Sources:** [Reddit Victim Report](https://www.reddit.com/r/xlm/comments/lr05sx/), [Stellar Expert Tx](https://stellar.expert/explorer/public/tx/187ee485bf829ed7c9f3a1fecd89b4d147e126c6bc1c1d9c2d106952584f9a0f), [Stellar History Archive](https://history.stellar.org/prd/core-live/core_live_001/transactions/02/08/f1/transactions-0208f17f.xdr.gz).

### `S05` — CoinEx Hot-Wallet Compromise (2023-09-12 UTC)
- **Layer:** Centralized exchange custody (Application)
- **Verified loss:** **4,321,978 XLM** (~$519,043 at Neptune Mutual valuation), independently decoded as a `CreateAccount` on Ledger `48,079,442` ([`2b9ce211`](https://stellar.expert/explorer/public/tx/2b9ce2113f119e49d00a5115ba02ad3247f540ba663b8ee9b20fa34fdb059e67)).
- **Pre-incident observables:** Unannounced `CreateAccount` of 4.32M XLM to a brand-new external destination; public data does not document pre-existing internal recipient allowlists or prior alert timestamps.
- **Post-incident facts (hidden):** Private-key compromise attribution, multichain $70M total, CoinEx compensation announcement.
- **Decision point & IMMUNE scope:** Custodian hot-wallet key compromise outside V13 custody (**Category D**). Conservative preventable loss: `0 XLM`.
- **Sources:** [CoinEx Disclosure via BeInCrypto](https://beincrypto.com/latest-progress-of-the-hacking-attack-on-sep-12-2023/), [Neptune Mutual](https://medium.com/neptune-mutual/taking-a-closer-look-at-coinex-exploit-2fa68ba24cd4), [Stellar Expert Tx](https://stellar.expert/explorer/public/tx/2b9ce2113f119e49d00a5115ba02ad3247f540ba663b8ee9b20fa34fdb059e67).

### `S06` — YieldBlox DAO Pool on Blend V2 (2026-02-22 UTC)
- **Layer:** Soroban lending market & oracle configuration (Application / DeFi)
- **Verified loss:** `61,249,278.31 XLM` + `1,000,196.70 USDC` borrowed against inflated `USTRY` collateral (~$10.2M gross); Stellar Tier-1 validators quarantined `48,069,094 XLM` (~$7.3M). Independent summation of Script3's remediation CSVs confirms distributions of `59,619,554.85 XLM`, `982,541.44 USDC`, `13,323.03 EURC`, and `14,690,742,349,885` raw LP units (separate accounting category from stolen proceeds).
- **Pre-incident observables:** Near-zero SDEX orderbook depth on `USTRY/USDC`; Reflector VWAP spot oracle without circuit breaker; prior to the borrow step, a ~100× price jump (`$1.05 → $106.73`).
- **Post-incident facts (hidden):** Borrow bad debt, liquidations, validator quarantine, Script3 remediation logs.
- **Decision point & IMMUNE scope:** Lending protocol collateral oracle & borrow guard. IMMUNE V13 does not gate Blend V2 borrowing (**Category D**). Conservative preventable loss: `0`.
- **Sources:** [Blockaid Analysis](https://blockaid.io/blog/73-quarantined-how-blockaid-and-stellar-validators-contained-a-10m-price-manipulation-attack), [Script3 Remediation Logs](https://github.com/script3/yieldblox-incident-remediation/tree/main/logs), [Rekt](https://rekt.news/yieldblox-rekt).

### `S07` — CometDEX `BLND-USDC` Pool Exploit (2026-08-25 UTC)
- **Layer:** Soroban AMM smart contract (Application / DeFi)
- **Verified loss:** **717,518.92 USDC** net extracted (`747,800.92 USDC` drained vs `30,282 USDC` initial seed; first exploit call Ledger `64,112,340`, `03:51:02 UTC`). Later white-hat remediation distributed `25,214,717.71 BLND` + `201,805.65 USDC` to 510 recipients.
- **Pre-incident observables:** Pool swap function accepted `token_in == token_out`, overwriting reserve accounting copy during identical-asset swap calls.
- **Post-incident facts (hidden):** 36-round flash-loan loop, reserve drift, NEAR Intents bridging, white-hat recovery.
- **Decision point & IMMUNE scope:** Internal AMM swap validation bug. Existing LP liquidity was controlled by Comet's AMM contract, not an IMMUNE payment vault (**Category D**). Conservative preventable loss: `0 USDC`.
- **Sources:** [Olympix Postmortem](https://olympix.security/blog/cometdexs-718k-loss-and-how-olympix-would-have-prevented-it), [Script3 Postmortem](https://x.com/script3official/status/2093365171846533577), [Zenith Remediation](https://lumenloop.com/knowledge/zenith-protocols-distributed-25-2-million-blnd-201-805-usdc-AaJiYqjudkKbP-iZxNQqFg).

### `S08` — Bidali Corporate Wallet-Reserve Abuse (2026-10-17–22)
- **Layer:** Corporate customer-wallet provisioning (Application / Treasury Ops)
- **Verified loss:** ~987 XLM (~$180 USD) in abused 3-XLM onboarding reserves plus nine unauthorized $5 gift cards.
- **Pre-incident observables:** Nearly 200 new `3 XLM` reserve subsidies triggered in one day (concentrated within ~1 hour on Oct 18) with newly funded accounts rapidly depleted.
- **Post-incident facts (hidden):** Total 987 XLM aggregate, attacker linkage, gift card redemption, Bidali's subsequent cold-storage and hourly cap remediation.
- **Decision point & IMMUNE scope:** Dynamic customer onboarding wallet funding does not fit V13's pre-registered vendor allowlist (**Category D** for direct onboarding, though relevant to treasury refill-cap research). Conservative preventable loss: `0 XLM`.
- **Sources:** [Bidali October 2026 Security Update](https://bidali.ca/blog/security-update-october-2026).

### `S09` — VELO Bridge Partner Unauthorized Stellar Releases (2026-12-17 UTC)
- **Layer:** Bridge treasury & off-chain release authorization (Application / Treasury)
- **Verified loss:** **829,213,668 VELO** across **95 independently verified Horizon outgoing payments** between `20:30:11` and `22:51:41 UTC` from bridge account `GDC6UKBNH5KOYYYDYEJV5NASIS5SFW7LCAOQSC4RLBUMQ7PSKOYKTR3Q` to `GCQFVX44J3JM6BO7KPCLXNNS7RGSSH6OUPOL2MMTJ6DVUT4STQJIJOP5`:
  - `3 × 14,000 VELO` = `42,000 VELO` (starting `20:30:11 UTC`, [`aedc69d6`](https://stellar.expert/explorer/public/tx/aedc69d6750bbca5f1f1f6044f284fa8f3962e3e414a834b6434d7d8b245b0af))
  - `50 × 559,000 VELO` = `27,950,000 VELO` (starting `20:34:11 UTC`, [`05fdcbae`](https://stellar.expert/explorer/public/tx/05fdcbae975281793e394fd5120dcb00cc7dadcc183ac9df9e9fe639f0f2a47b))
  - `40 × 20,000,000 VELO` = `800,000,000 VELO` (starting `21:05:21 UTC`, [`bf3610ff`](https://stellar.expert/explorer/public/tx/bf3610ffa0c8fbb57a01e4af5e949271de0adf2c0a943a9d0aa358d7c2eb3cca))
  - `1 × 1,211,668 VELO` + `1 × 10,000 VELO` (final [`615065d6`](https://stellar.expert/explorer/public/tx/615065d610b443fd2c8c7a925d1f5e731de59ac41d498173b53a80a30b742f0c))
  - Public forensic estimate: ~$1.7M pre-sale market value; ~3.06M XLM (~$372,000) realized sale proceeds.
- **Pre-incident observables:** Brand-new destination with 53 prior incoming `0.001 VELO` micro-transfers; escalating sequential releases (`14k → 559k → 20M`); lack of valid matching cross-chain burn proof.
- **Post-incident facts (hidden):** Eventual 95-transfer total, token dump into XLM, Velo's Dec 19 disclosure.
- **Decision point & IMMUNE scope:** Outbound treasury reserve release (**Category B**, conditional on prior integration of bridge treasury reserves into an independently controlled IMMUNE vault without compromised bypass). Conditional remaining gross exposure upper bounds: `829.21M VELO` (before tx 1), `829.17M VELO` (before tx 4 / `559k` jump), `801.22M VELO` (before tx 54 / `20M` jump). Demonstrated historical savings: `0 VELO`.
- **Sources:** [Velo Announcement](https://x.com/veloprotocol/status/2134227249033273383), [Stalkchain Reconstruction](https://stalkchain.com/news/velo-bridge-exploit-829m-velo-stellar-xlm-dump), [Horizon Payment History](https://horizon.stellar.org/accounts/GCQFVX44J3JM6BO7KPCLXNNS7RGSSH6OUPOL2MMTJ6DVUT4STQJIJOP5/payments?limit=200).

---

## 3. Separately Documented Protocol-Level Events (`P01`–`P02`)

- **`P01` — Stellar Core `MergeOPFrame` Inflation Bug (April 2017, Network Layer, Cat D):** Official Stellar Core release notes confirm unauthorized XLM minting patched April 6–30, 2017; Messari estimated ~2.25B XLM (~$10M at the time), offset by SDF reserve burn. Excluded from dated application-loss totals because exact first mint timestamp is unavailable and supply inflation is outside vault custody (`0` preventable by IMMUNE). Sources: [Stellar Core Release Notes](https://github.com/stellar/stellar-core/blob/master/docs/software/security-protocol-release-notes.md), [Messari / Blockworks](https://app.blockworks.com/report/messari-research-stellar-suffered-and-quietly-patched-a-2-2-billion-xlm-inflation-bug-in-2017).
- **`P02` — Historical SDEX Dust-Trade Rounding Shortfall (2018-09-02, Ledger 19,786,453, Network Layer, Cat D):** Independently decoded tx [`4540bda4`](https://stellar.expert/explorer/public/tx/4540bda4fe37c1bff4969503260545e77e4596d643771aaa5578641b2366d0b3) matching 88 dust offers (`0.0000001 BTC` each for `0.001 XLM`), causing `~0.2003874 XLM` execution shortfall before Protocol 10 fix. Below IMMUNE's payment layer (`0` preventable). Sources: [OrbitLens](https://medium.com/@orbit.lens/tiny-things-matter-or-detective-novel-featuring-stellar-dex-1f11e52c01d3), [Stellar Core Release Notes](https://github.com/stellar/stellar-core/blob/master/docs/software/security-protocol-release-notes.md).

---

## 4. Documented Ecosystem Patterns Excluded from the Strict Count

These real threat classes are documented in SDF/wallet guidance but lack independently verified per-incident permanent loss totals, so they are **never** counted as verified historical incidents (though their mechanics inform our strictly separated Track-2 counterfactual benchmark):

1. **Account Signer Hijack (`SetOptions` `addSigner` + `masterWeight=0`):** Documented attack vector ([Stellar Ops](https://developers.stellar.org/docs/learn/fundamentals/transactions/list-of-operations), [StellarTerm report](https://www.reddit.com/r/Stellar/comments/1c0e2sb/)). Category C (pre-signing warning) / D (post-key theft).
2. **Memo Phishing & Imitation Account Viewers:** [Cyberint report](https://e.cyberint.com/hubfs/Phishing%20for%20Lumens%20A%20Stellar%20Stealing%20Campaign.pdf) (12,047 XLM observed on receiving account, unverified victim attribution). Two community loss claims (`11,326 XLM` and `28,668 XLM`) were independently decoded as `0.001 XLM` and `0.5 XLM` memo return-request transactions (`a03c9166`, `7541cc19`) and excluded.
3. **Fake Assets, Issuer Impersonation & Claimable Balance Phishing:** [SDF Scam Guidance](https://stellar.org/blog/foundation-news/how-to-protect-yourself-from-scammers). Category B (corporate asset allowlist) / C (wallet warning).
4. **QSI / WhipLash347 Token Promotions:** [LOBSTR Warning](https://lobstr.freshdesk.com/support/solutions/articles/151000206209), [VICE](https://www.vice.com/en/article/qanon-crypto-scam-whiplash347/). Individual net losses unverified.
5. **Missing / Wrong Memo Exchange Deposits (SEP-29):** [SDF Memo-less Payments](https://stellar.org/blog/developers/fixing-memo-less-payments), [SEP-29](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0029.md), Robinhood/Binance ~$2,800 dispute (unresolved/unverified permanent loss).
6. **AnchorUSD Withdrawal Complaints:** Unverified permanent loss schedule; Category E/D.
7. **Cross-Chain TON/XLM Arbitrage Deception ([Bybit](https://tech.bybit.com/posts/cross-chain-arbitrage-scam.html)):** ~$80k lost primarily on TON, not Stellar-native.
8. **Unreconciled LOBSTR User Report (~50,000 XLM, Aug 2022):** Supplied hash `eba96647...` did not reconcile against the stated date window; Category E.

### Key Data Gap for IMMUNE's Corporate Payment Market
We found **zero** publicly verified Stellar Disbursement Platform (SDP) or corporate Stellar USDC treasury incidents with independently confirmed permanent losses from duplicate invoices or wrong-recipient payroll. That gap is disclosed openly throughout our benchmark and financial value reports.
