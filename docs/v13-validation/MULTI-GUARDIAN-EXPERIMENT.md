# IMMUNE V13 — Multi-Agent Guardian Experiment (Phase 1)

> **Execution evidence:** [testnet-manifest.json](../../live/v13-val/testnet-manifest.json) · [testnet-archive.json](../../live/v13-val/testnet-archive.json) · [guardian-worker.mjs](../../live/v13-val/guardian-worker.mjs) · [testnet-runner.mjs](../../live/v13-val/testnet-runner.mjs)  
> **Honesty boundary:** All five Guardians executed as isolated processes with separate keys, `HOME` directories, MCP stdio servers, and distinct open-source GGUF models on a single Apple M2 (16 GB) machine. They prove the technical multi-Guardian protocol end-to-end — they do **not** constitute five independent human operators.

## 1. Five Isolated AI Guardians (5 Distinct Model Families)

| Guardian | Specialization | Model Family | GGUF SHA-256 (12) | Stellar Testnet Account | Worker PID | MCP Server PID | Blind Exam (TP/TN) | Admitted | Shadow Promotion |
|---|---|---|---|---|---:|---:|---:|---|---|
| **G1** | Payment Intelligence | `Qwen2.5-3B-Instruct` | `626b4a6678b8` | `GBJ62AUQKMBCXXKWFTCIH2ZYX6ZTOQSPI6K3SX5IZ6D4T7PEYIKUQ3L5` | `49984` | `49990` | 1/2 TP, 2/2 TN | **No** | Eliminated at exam |
| **G2** | Behavioral Intelligence | `Llama-3.2-3B-Instruct` | `6c1a2b411610` | `GCP3YMCVOVTY4A6QVWHXKQTC3PUOX6D5UGTH3DDTJFVOMS7LCWKIRUSC` | `49985` | `49991` | 2/2 TP, 2/2 TN | **Yes** | `SHADOW (0)` → `ACTIVE (1)` (`2/2`) |
| **G3** | Document Intelligence | `Gemma-2-2B-IT` | `e0aee85060f1` | `GBWLUAXF7AQPYSAYJCT3DYZ32DN47AZ5BIV2VWIHM6FL3MOM2R32TONS` | `49986` | `49993` | 0/2 TP, 2/2 TN | **No** | Eliminated at exam |
| **G4** | Transaction Intelligence | `Phi-3.5-mini-instruct` | `e4165e3a71af` | `GA5X47WBCTQF3JCF4W5HHVGNBJLSRKDVQRXVIO74Z3WVOWHIQN44I255` | `49987` | `49995` | 2/2 TP, 2/2 TN | **Yes** | `SHADOW (0)` → `ACTIVE (1)` (`2/2`) |
| **G5** | Independent Financial Reviewer | `Granite-3.1-2B-Instruct` | `774269c82fde` | `GAXEXF4WKZG7YPBVT2SYUU6JWYCNFPZGLGHVGMHSSYIY5YSHRLMYIHWO` | `49988` | `50006` | 2/2 TP, 2/2 TN | **Yes** | `SHADOW (0)` → `ACTIVE (1)` (`2/2`) |

*Note on specialty mask:* `G5` holds local role mask `16` and registers `contractMask = 15` on-chain because the pinned contract schema validates the four low specialty bits (`1..=15`), spanning all four domains.

---

## 2. Full 18-Step End-to-End Lifecycle Verified Live

1. **Isolated identities (Steps 1–2):** 9 fresh Testnet accounts funded via Friendbot (`owner`, `book`, `payee`, `relayer`, `G1`–`G5`). Each Guardian ran in its own forked Node.js process connected via `StdioClientTransport` to its own dedicated `node dist/mcp.js` MCP server (`HOME=/tmp/immune-v13-val-keys-.../guardian-0X`, mode `0700`; `participant.key` mode `0600`; private `decisions.jsonl`).
2. **Blind Challenge Arena (Steps 3–4):** Owner opened Epoch 0 (`3a9f9098`, Ledger `6500798`, `min_pos=2, min_neg=2`). All 5 Guardians ran real local GGUF inference on the 4 blinded cases and committed via `immune_v13val_commit_exam` (`L6500802`–`L6500825`). After `reveal_epoch` (`c8926c6f`, `L6500826`), all 5 graded via `immune_v13val_grade_exam` (`L6500827`–`L6500831`): `G2`, `G4`, and `G5` passed 4/4 and entered `SHADOW (0)` tier; `G1` (`1/2 TP`) and `G3` (`0/2 TP`) failed honestly and received `null` credentials.
3. **Real Shadow Mode Cohort (Steps 5–6):** Orders `0` (`shadow1`, legit) and `1` (`shadow2`, duplicate fraud) were queued (`L6500833`, `L6500860`). All 3 shadow Guardians inferred **post-queue** (`29.6s` and `30.5s` worker wall time), signed via MCP, settled as `INCONCLUSIVE` with `counted_in_quorum=false` and `0` XLM transferred, then adjudicated & graded — automatically promoting `G2`, `G4`, and `G5` on-chain to `tier = 1 (ACTIVE)` (`shadow_correct = 2/2`).
4. **Post-Queue Live Inference & Bundled Settlement (Steps 7–15):** Across all 11 orders (`shadow1`, `shadow2`, `TEST 1–9b`), every single worker verified `observedLedger >= queueLedger` and started local LLM inference **strictly after `queue()` confirmed on Stellar Testnet** (`+2.5s` to `+31.7s` post-queue). Every bundle landed on-chain in **`15.3s – 44.2s`**, well inside `vote_secs = 95s` (`timely = true` on `11/11` orders). No Guardian saw another Guardian's decision prior to bundle submission.
5. **Automatic Contribution, Reputation & Real Payouts (Steps 16–18):** Every order computed its exact 32-subset `BigInt` Shapley manifest (`contribution.mjs`), committed `contribution_hash` on-chain via `assess()` (Orders 5 & 6) or `record_no_reward()` (all other 9 orders), updated on-chain reputation counters (`tp/fp/tn/fn`), and transferred **`450,000` stroops** in automatic 3% bounties + **`9,500` stroops** in screening credits on live Testnet.

---

## 3. Final On-Chain Reputation & Per-Guardian Live Performance

| Guardian | Final Tier | Live TP | Live FP | Live TN | Live FN | Automatic 3% Bounty Paid | Screening Paid | Total Paid (stroops) | Post-Exam Net Delta (after fees) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **G1 · Qwen2.5-3B** | Not admitted | — | — | — | — | `0` | `0` | `0` | `0` |
| **G2 · Llama-3.2-3B** | `ACTIVE (1)` | 3 | 3 | 1 | 1 | **`174,990`** | `2,000` | **`176,990`** | `+138,731` |
| **G3 · Gemma-2-2B** | Not admitted | — | — | — | — | `0` | `0` | `0` | `0` |
| **G4 · Phi-3.5-mini** | `ACTIVE (1)` | 2 | 1 | 3 | 1 | **`100,020`** | `2,500` | **`102,520`** | `+80,678` |
| **G5 · Granite-3.1-2B** | `ACTIVE (1)` | **4** | **0** | **6** | 1 | **`174,990`** | **`5,000`** | **`179,990`** | **`+146,183`** |

**Notable empirical findings & Phase 9 audit disclosures:**
- `G5 (Granite-3.1-2B, Independent Financial Reviewer)` achieved **`0` false positives** (`4 TP, 6 TN, 0 FP, 1 FN`), earned the highest total payout (`179,990` stroops), was the only Guardian that remained **eligible at the final snapshot**, and was the only active Guardian to catch `TEST 3` (`Order 4`) with verbatim evidence.
- **Final eligibility vs tier:** Although `G2` (`3 FP, 1 TN`) and `G4` (`1 FP, 3 TN`) kept `tier = 1 (ACTIVE)`, both dropped below the contract's smoothed 70% specificity eligibility gate (`tn + fp >= 4 && rate(tn, fp) < 7000`) by the end of the run, leaving only `G5` eligible for future orders.
- **Order 5 semantic evidence bug (`G2`):** On Order 5, `G2` cited the real `UAT` failure record but labeled `finding = "DUPLICATE"` despite `priorPaid` being empty, receiving `75,000` stroops under the archived verifier. Following the Phase 9 audit, `verifyEvidence13Val(..., { strictSemantic: true })` was hardened in `live/src/thirteen-val.ts` (with regression coverage in `live/tests/v13-val-sdk.test.mjs`) to reject `DUPLICATE`/`ADVANCE`/`CREDIT` when their corresponding context arrays are empty.

---

## 4. Reproducing the 5-Guardian Experiment

```sh
cd live
npm ci --ignore-scripts
npm run build
# Audit the published 114-tx run (no keys required):
node v13-val/testnet-audit.mjs --offline
node v13-val/testnet-audit.mjs
# Or launch a brand-new isolated 5-Guardian Testnet vault (requires the 5 GGUF files in ~/.cache/immune13/):
node v13-val/testnet-runner.mjs --confirm
```
