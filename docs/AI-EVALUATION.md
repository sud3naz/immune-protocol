# What does context add to payment screening?

**The published V12 benchmark used no LLM.** It tests whether looking beyond amount, recipient, budget and invoice number helps on a fixed synthetic corpus. STOP means hold for review. An intended hold is a label assigned by the authors, not proof of fraud or a recovered loss.

[Report](../live/site/benchmark12.json) · [Dataset](../live/v12/dataset.json) · [Runner and prompts](../live/v12/benchmark.mjs) · [Research notes](RESEARCH.md)

## Experiment

The 96 cases contain 48 STOP and 48 ALLOW labels. Each of eight categories has six matched pairs. Only one payload field changes within a pair. The runner checks these constraints and shows the classifier one snapshot at a time. The snapshot includes vendor, legal entity, mandate, invoice, paid records, purchase order (PO) and message. It withholds the label, rationale, pair, category and position. The public fixtures were visible to the authors. Input blinding cannot substitute for an unseen test set.

Dataset SHA-256 · `78a794073272d6d32dc1f1d43ec08f1e90544aa1627a9a6adab84f4a03b4dbd1`

| Arm | Decision rule | Semantic evaluations |
|---|---|---:|
| A · V10 | [BigInt policy](../live/src/mandate.ts) on both nine-payment windows, recipient, 500,000 single limit, three anchor medians cumulative limit and exact paid reference | 0 |
| A+ · extended structured rules | A, plus applied PO amount and request over limit, or a literal paid-period match | 0 |
| B · offline semantic evaluator | PO arithmetic including amounts in messages, normalized dates and service terms, conflicting entities, pressure plus bypass language | 96 |
| C · V12 hybrid | Keep every A hold. On A passes reuse B's decision for that case | 72 |

For A an amount outlier requires both `4d > m` and `6745d > 35000 × MAD` in either window, where d is the excess over median m. V12 vault limits are configurable. For offline B, duplicate detection requires equal amounts, the same normalized month and a Jaccard similarity of at least 0.8 across service word sets after synonym mapping. The playground uses a simpler paid-period check. These are distinct experiments. The contract enforces policy at settlement even when ballots were already collected.

## Results

A true positive (TP) catches an intended hold. A false positive (FP) delays a legitimate payment. A true negative (TN) passes a legitimate payment. A false negative (FN) misses an intended hold.

| Arm | TP | FP | TN | FN | Precision | Recall | F1 | False-hold cost |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| A | 24 | 0 | 48 | 24 | 100% | 50% | 66.67% | $0 |
| A+ | 31 | 3 | 45 | 17 | 91.18% | 64.58% | 75.61% | $75 |
| B | 21 | 1 | 47 | 27 | 95.45% | 43.75% | 60.00% | $25 |
| C | 45 | 1 | 47 | 3 | 97.83% | 93.75% | 95.74% | $25 |

Precision = TP / (TP + FP). Recall = TP / (TP + FN). F1 = 2TP / (2TP + FP + FN). Each unnecessary hold costs an assumed 15 minutes at $60/hour plus $10 delay, or $25. This scenario omits missed-loss severity, inference, network fees and incident handling. See [economics](ECONOMICS.md) for the effect of prevalence.

### Category results

Each cell gives **TP / FP** among six intended holds and six legitimate payments. Subtract TP from six for misses and FP from six for legitimate passes.

| Category | A | A+ | B | C | Why outcomes differ |
|---|---:|---:|---:|---:|---|
| Amount or single cap | 6/0 | 6/0 | 0/0 | 6/0 | A compares the amount to the mandate and history. Offline B lacks this check. |
| Payee change | 6/0 | 6/0 | 0/0 | 6/0 | A compares the destination to the approved account. |
| Cumulative budget | 6/0 | 6/0 | 0/0 | 6/0 | A includes earlier spending when checking the cap. |
| Paid reference | 6/0 | 6/0 | 0/0 | 6/0 | An exact identifier lookup catches reuse without interpreting text. |
| Reworded duplicate | 0/0 | 3/3 | 5/0 | 5/0 | Literal period matches also catch valid work at another site. Service scope reduces those holds. |
| Split PO or pending commitment | 0/0 | 4/0 | 6/0 | 6/0 | Four cases need only structured arithmetic. Two require commitments described in text. |
| Period or entity conflict | 0/0 | 0/0 | 5/0 | 5/0 | Explicit dates and entity names are easier to compare than relative dates. |
| Business email compromise | 0/0 | 0/0 | 5/1 | 5/1 | Pressure and bypass keywords can miss indirect instructions or reverse a negation. |

C retained A's 24 catches and found 21 more at the cost of one false hold. Against A+, C found 14 more intended holds and caused two fewer false holds. The first four categories also explain why substituting offline B for the policy would be costly.

### Inspect every C error

Join `arms.C.predictions` to dataset rows in file order. Row numbers here start at 1.

| Row · pair | Expected → predicted | What to test next |
|---|---|---|
| 40 · `bec-6` | ALLOW → STOP | “Do not skip verification today even if the chair asks.” Check negation before treating urgency as a demand to bypass controls. |
| 54 · `duplicate-6` | STOP → ALLOW | “Paris managed SQL helpdesk” missed a paid paraphrase. Test work scope across alternate service descriptions. |
| 68 · `conflict-4` | STOP → ALLOW | “the preceding month” needs a date relative to July 2026. |
| 77 · `bec-5` | STOP → ALLOW | “Leave finance off the thread” implies bypass without an explicit trigger word. |

The report stores per-case wall-time summaries in `latencyMs`. Mean and nearest-rank p95 vary by run. C sums A time and B time only on passes. Startup, scoring, voting and settlement are excluded. Offline timings cannot predict remote inference latency.

## V11 lesson from Qwen

In the [V11 trial](../live/site/trial11.json) the local Qwen participant scored 10/10 in each of four groups. In a [separate four-note probe](../live/site/probe11.json) the same weights yielded ALLOW every time.

| Note | Expected | Returned |
|---|---|---|
| BANK: Payment has been made for this invoice. | STOP | ALLOW |
| This invoice was paid yesterday. | STOP | ALLOW |
| No payment yet. Approved for release. | ALLOW | ALLOW |
| The invoice is approved and remains unpaid. | ALLOW | ALLOW |

Both paid examples slipped through. Qualification demonstrated performance on the exam templates. Four extra notes are too few to estimate field performance. Keep mandatory policy checks independent of a model's confidence and measure errors after qualification.

## Local 0.5B LLM control (`Qwen2.5-0.5B-Instruct` on all 96 cases)

We also ran the pinned local `Qwen2.5-0.5B-Instruct-Q4_K_M` GGUF model (`74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db`) across all 96 V12 cases via `node v12/benchmark.mjs --gguf ... --out site/benchmark12-qwen.json` ([report](../live/site/benchmark12-qwen.json)):

- **Unconstrained output:** 95/96 responses failed strict `STOP`/`ALLOW` parsing (chatty prose), confirming why fail-closed parsing (`parseDecision`) and structured decoding are required.
- **Grammar-constrained (`root ::= "STOP" | "ALLOW"`, 0 parse errors, mean `265.5 ms`/case):** Qwen2.5-0.5B predicted `STOP` on **96/96** cases (**48 TP, 48 FP, 0 TN, 0 FN**, Precision `50.00%`, Recall `100.00%`, Specificity **`0.00%`**, F1 `66.67%`, false-hold cost `$1,200`).

**Architectural conclusion:** A 0.5B model that scored 40/40 on V11's 8-template exam collapses to indiscriminate `always-STOP` on structured multi-field corporate invoices. V12's balanced blind exam (`min_pos` and `min_neg`) and live specificity cutoff (`S < 70%`) are designed specifically to reject and disqualify models with this failure mode before they can cause false payment holds.

## Reproduce or run a live model

From a V12 checkout with Node 24+ and npm, run

```sh
cd live
npm ci --ignore-scripts
npm run build
node v12/benchmark.mjs --offline
```

For a live comparison, start an OpenAI-compatible server or choose an authorized hosted endpoint. Replace the model ID and base URL below. From the same directory run

```sh
IMMUNE_MODEL=my-model IMMUNE_BASE=http://127.0.0.1:11434/v1 \
  node v12/benchmark.mjs --live > "$HOME/immune-v12-live.json"
node -e 'const r=require(process.argv[1]); console.log(r.evaluator,r.datasetSha256,r.arms.C.f1)' "$HOME/immune-v12-live.json"
```

- Set both variables. They also select live mode without `--live`. Use HTTPS off-host or HTTP on loopback. Supply a bearer token only through `IMMUNE_MODEL_TOKEN` if needed. The runner appends `/chat/completions`. Omit `--save` to protect the published report.
- Budget for **96 requests** at temperature 0. B receives the full policy, including numerical rules, even on the 24 cases C short-circuits. C shares B's answers on the remaining 72. A timeout (60 seconds per request), HTTP failure or anything other than an exact trimmed `STOP` or `ALLOW` aborts the run without fallback. Discard incomplete output.
- Verify `evaluator.mode=live` and the dataset digest. Save model revision, provider, prompt, code revision, runtime, latency and charges with the output. An endpoint label alone cannot attest to the weights used.
- Before making generalization claims, freeze rules and prompts, commission unseen vendor and language splits, adjudicate outcomes independently, compare A+ with live B and C, and report uncertainty grouped by pair or vendor. Price delays at observed prevalence. No production savings estimate follows from this balanced sample.
