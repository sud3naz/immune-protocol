# What the models added after accounting checks

[V13 guide](../../V13.md) · [Benchmark and raw responses](../../live/site/benchmark13.json) · [Matched diagnostics](../../live/site/contribution13.json) · [Lab](../../live/v13/lab.mjs) · [Python specialist](../../live/v13/ml_specialist.py)

**M2 was the strongest tested policy by buyer value.** It combines deterministic advance reconciliation with neural service matching. The two larger chat models contributed no verified detections under the broad benchmark prompt. The separate [five-order trial](TESTNET-EVIDENCE.md) asks a much narrower question.

## Evaluation contract

The [generator](../../live/v13/dataset.mjs) produced 540 seeded synthetic English and Turkish cases. [Training and development](../../live/v13/dataset-train.json) used 240 rows from V01–V12. [Frozen test](../../live/v13/dataset-test.json) used 300 rows from V13–V28, with 150 matched pairs. Held-out vendors share authored scenarios. No independent company supplied these invoices.

STOP and REVIEW count as interventions. ALLOW and ABSTAIN receive no detection credit. A false positive delays a legitimate payment. Missing evidence is an intervention target with zero priced loss. The table scores each simulated policy across the same 300 rows, including fallbacks. Dollar columns are [scenarios per D pass](FINANCIAL-VALUE.md) at 0.1% residual prevalence. D is the reference. A receives no incremental credit by construction.

| Policy | TP | TN | FP | FN | Accuracy | Buyer NFV |
|---|---:|---:|---:|---:|---:|---:|
| A · V10/V12 core rules | 50 | 150 | 0 | 100 | 66.67% | — |
| D · enterprise accounting | 100 | 150 | 0 | 50 | 83.33% | $0.00 |
| M1a · Qwen 0.5B original | 110 | 120 | 30 | 40 | 76.67% | −$2.03 |
| M1b · Qwen 0.5B simplified | 110 | 120 | 30 | 40 | 76.67% | −$2.03 |
| M2 · D, Nomic and advances | 130 | 140 | 10 | 20 | **90.00%** | **+$7.49** |
| M3 · calibrated ML | 130 | 139 | 11 | 20 | 89.67% | +$7.33 |
| M4 · routed Qwen 3B | 100 | 150 | 0 | 50 | 83.33% | −$0.30 |
| M5 · routed Llama 3B | 100 | 150 | 0 | 50 | 83.33% | −$0.30 |
| V13 · selective committee | 130 | 139 | 11 | 20 | 89.67% | +$7.33 |

A checks recipient, limits, prior references and two median/MAD windows. D adds PO balance, posted credits, currency, legal entity and literal service/scope/period matches. Its remaining misses split evenly across advances, periods, service paraphrases, missing proof and verification bypass.

- **M2** uses 768-dimensional Nomic embeddings at a training-selected cosine cutoff of 0.54, with scope, amount and period equality checked separately. It catches the ten advance cases via arithmetic and ten positives each in period and service. All ten legitimate service controls were also held. It missed all missing-proof and bypass positives. Each language yielded 65 TP, 70 TN, 5 FP and 10 FN. Shared templates limit the interpretation of that symmetry.
- **Critical Phase 11 Independent Audit Comparator (Post-hoc):** An independent Astra 6.3 reviewer tested a purely deterministic rule (`D + advance reconciliation + matching scope, period, and amount` with **zero** embeddings or ML) on the frozen 300 test cases and reproduced **300/300** of M2's decisions (`130 TP, 10 FP, 90.00% accuracy, +$7.49 buyer NFV at 0.1%`). Therefore, `M2` in the frozen benchmark must be read as a **mixed accounting + embedding policy**, and the frozen 300-case benchmark does **not** isolate incremental embedding value beyond stronger deterministic accounting rules. Only the exploratory evidence-first LLM follow-up (`ablation13.json`) moved beyond those structured fields on BEC and missing-proof cases.
- **M3** averages sigmoid-calibrated gradient boosting and logistic regression. Accounting fields, Nomic features and character TF-IDF enter training. Four outer vendor folds and three inner calibration folds use only training vendors. The hold threshold is 0.5. A train-selected F2 routing threshold near 0.475 serves a separate purpose.
- **M4 and M5** saw the same 30 of 41 eligible D passes, selected by ascending payload hash after an M2 alert or the ML routing threshold. Both saw 23 positives and seven negatives. The remaining rows use D. The committee keeps mandatory D, either specialist alert, a verified record hold, agreeing message findings or a message hold backed by the ML routing threshold.

## Failure log

**Prompt simplification failed.** On 60 matched diagnostic rows Qwen2.5-0.5B returned STOP 60 times on each prompt. Thirty legitimate cases were held each time. With temperature and grammar fixed, changing the prompt corrected zero decisions. This disqualifies that configuration. It does not identify model size as the cause. D filled the other 240 rows.

**Action-first JSON failed.** Inspect `measured.llms` alongside `methodology.prompts.paired`. M4 had two rejected ALLOW/NONE responses with a nonempty P1 citation. M5 had 29 rejected ALLOW responses paired with 12 DUPLICATE, 13 ADVANCE and four BYPASS findings. Rejections became abstentions. No unknown citation was counted as a verified detection. Ordering the action first is a plausible failure mechanism. Test evidence-first ordering on new cases before claiming causation.

**Dates affected raw similarity.** Early development found that dates embedded in service descriptions could dominate similarity. The frozen lab embeds service text and checks period separately. There is no controlled before/after estimate for date removal. The trial still embeds dated strings for diagnostics. Its December control scored about 0.949 against November, higher than the November paraphrase at about 0.829. The trial did not vote on this score. The measured model metadata also records tokenizer and EOS warnings.

**Trial and lab accept different outputs.** In the trial the prompt explicitly assigns different months to ALLOW and December includes a new-cycle message. The SDK accepted Llama's ALLOW/NONE with an existing prior ID on orders 1 and 3. The lab rejects that combination. Preserve the original scores and harmonize both verifiers before a new comparison.

## Follow-up on selected messages

The [evidence-first experiment](../../live/v13/ablation.mjs) selected all 40 BEC and missing-proof test cases by known category. The original router sent neither category to M4 or M5. The follow-up changed the task, inputs, prompt, schema, generation budget and consistency check. Its [separate report](../../live/site/ablation13.json) records Llama at 20 TP and 20 TN and Qwen at 20 TP, 13 TN and 7 FP. Both had zero rejections. The checker tests action consistency without verifying the requested quote against the message.

This exploratory result suggests a useful specialist. It cannot isolate schema order, revise frozen scores or establish value under a deployable router. To replicate after installing both 3B models, run `node v13/ablation.mjs` from `live/` in a disposable checkout. It replaces the follow-up report.

## Reproduce or rescore

Recorded environment was Apple M2 Metal, Node v25.6.0, node-llama-cpp 3.22.5, scikit-learn 1.6.1, NumPy 2.0.2 and SciPy 1.13.1. Timings omit cold load and training. Composite p95 was 4,072.84 ms versus 10.18 ms for M2 on this run. The [snapshot](state.json) pins files, hashes and prompt locations.

Run in a disposable checkout. Every lab mode writes both reports. For scoring saved predictions without GGUF inference, start at the repository root.

```sh
cd live
npm ci --prefix v7 --ignore-scripts
shasum -a 256 v13/dataset-{train,test}.json
node v13/lab.mjs --rescore
```

For fresh inference install Python dependencies in an isolated environment with `python3` on PATH, provide compatible native binaries for node-llama-cpp, and place licensed GGUF files at the paths in [state.json](state.json). Compare file hashes first.

```sh
python3 -m pip install numpy==2.0.2 scipy==1.13.1 scikit-learn==1.6.1
node v13/lab.mjs
```

Use `node v13/lab.mjs --refit-specialists` separately to check specialist features against the saved run while retaining chat observations. Report backend differences and record any changed outputs. Rescoring cannot establish where the original inference ran.
