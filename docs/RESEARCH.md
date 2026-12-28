# Does invoice context change a payment decision?

A valid signature and a familiar amount can accompany a second request for the same work. The test asks which cases can already be handled with accounting controls, and where reading the description or supporting message helps. STOP means **hold for review**. A hold is neither a fraud finding nor a dollar of avoided loss.

## Reproduce the comparison

From the repository root with Node 24+ and npm, build the V10 runtime once.

```sh
cd live
npm ci --ignore-scripts
npm run build
node v12/benchmark.mjs --offline
```

Without model configuration, `node v12/benchmark.mjs --save` writes [the report](../live/site/benchmark12.json). Use `--offline --save` to force that mode even in a configured shell. To compare a real OpenAI-compatible chat model, replace the example model name and base URL, then run from the same directory.

```sh
IMMUNE_MODEL=my-model IMMUNE_BASE=http://127.0.0.1:11434/v1 \
  node v12/benchmark.mjs --live
```

For a hosted endpoint use HTTPS and supply `IMMUNE_MODEL_TOKEN` via the environment if needed. Setting both configuration variables also selects live mode automatically. This sends 96 separate synthetic payloads and the same policy prompt to `/chat/completions`, potentially incurring charges. Temperature is zero. A timeout, HTTP error or response other than STOP or ALLOW aborts the run. There is no fallback. Redirect stdout to keep a separate report. Adding `--save` replaces the published file. Record provider, model revision and runtime alongside a live run since responses can change.

## Design and results

[Dataset](../live/v12/dataset.json) · [Runner and prompt](../live/v12/benchmark.mjs) · [V10 arithmetic](../live/src/mandate.ts)

The fixed shuffled corpus contains six matched pairs per category. One field changes within each pair. Each payload is a separate snapshot for one vendor, with test stroops, pseudonymous account IDs, an invoice, two nine-payment samples, cumulative spend, relevant paid records, PO totals and a message. Paid records are context, not an exhaustive journal. The runner validates pair balance and single-field changes. It passes only the payload to a classifier. Labels, rationale, category, pair ID and row position are withheld. Predictions in the report follow dataset order. This is input blinding only. The authors could see the fixtures, and the answer key is public.

| Arm | TP | FP | TN | FN | Precision | Recall | F1 | False holds at $25 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| A · V10 | 24 | 0 | 48 | 24 | 100% | 50% | 66.67% | $0 |
| A+ · extended accounting | 31 | 3 | 45 | 17 | 91.18% | 64.58% | 75.61% | $75 |
| B · offline semantics | 21 | 1 | 47 | 27 | 95.45% | 43.75% | 60% | $25 |
| C · A then offline semantics | 45 | 1 | 47 | 3 | 97.83% | 93.75% | 95.74% | $25 |

**No LLM produced these results.** The offline evaluator is a deterministic, hand-written approximation of semantic review. In each cell below the first number is true holds out of six and the second is false holds out of six.

| Category | A | A+ | B | C |
|---|---:|---:|---:|---:|
| Amount or single cap | 6/0 | 6/0 | 0/0 | 6/0 |
| Recipient | 6/0 | 6/0 | 0/0 | 6/0 |
| Cumulative spend | 6/0 | 6/0 | 0/0 | 6/0 |
| Exact reference | 6/0 | 6/0 | 0/0 | 6/0 |
| Reworded duplicate | 0/0 | 3/3 | 5/0 | 5/0 |
| Split PO or pending commitment | 0/0 | 4/0 | 6/0 | 6/0 |
| Period or entity contradiction | 0/0 | 0/0 | 5/0 | 5/0 |
| Business email compromise | 0/0 | 0/0 | 5/1 | 5/1 |

- **A** calls V10 `rolling` with BigInts. For each window, with median m, median absolute deviation MAD and d = amount − m, both 4d > m and 6745d > 35000 MAD must hold to trigger an outlier. Either window can stop payment. A change of recipient, amount > 500,000, cumulative spend > 3 × anchor median or a previously paid reference independently stops it.
- **A+** also stops when applied + requested exceeds the PO limit or an already-paid service period matches literally for this vendor. Four split cases need only arithmetic. Exact period matching also flags legitimate work for a different site.
- **B** in offline mode checks PO arithmetic with numeric commitments extracted from text, normalizes month names, compares legal entities and combines pressure with bypass terms. For equal amounts in the same normalized month it compares service token sets after synonym substitution, requiring Jaccard similarity ≥ 0.8. It has no V10 guard. In live mode the model receives the entire policy, including numerical rules, and makes its own decision.
- **C** accepts A's STOP unconditionally. It uses B on the 72 remaining cases. B is also evaluated on the other 24 solely for its standalone score. Shared decisions avoid a second model draw. Latency is wall-clock per case, excluding startup and scoring. C sums the reused measurements. Mean and nearest-rank p95 in the JSON vary by run. They exclude voting and settlement.

The hybrid missed the Paris database helpdesk paraphrase, a relative date and an indirect request to exclude finance. It misread “Do not skip verification” as an instruction to bypass a control. Compare those errors with the three false holds from exact period matching before choosing an escalation policy.

The result establishes coverage of authored examples. Synonyms and patterns were developed with these fixtures visible. No independent holdout, supplier distribution, human adjudication or production prevalence was measured. A stronger rules engine could implement the offline detector. To test an AI claim, freeze prompts and thresholds, have a separate party author unseen vendor and language splits, score real models on the same blinded payloads, and price false holds at field prevalence. Resample by pair or vendor, since the two sides of a pair are correlated.

## Related work

The comparison concerns the role each system could play. It is based on project documentation, without a comparative performance test or a claim of feature exclusivity.

| System | Relevant mechanism | IMMUNE design question |
|---|---|---|
| [Forta](https://docs.forta.network/) | Detection bots and threat alerts | Can a private payable be checked against prior work before a transfer? |
| [Hypernative](https://www.hypernative.io/) | Monitoring and automated prevention | Which exact mandate conditions block settlement even if reviewers approve? |
| [Blockaid](https://www.blockaid.io/) | Transaction validation and simulation | Would an otherwise valid transfer pay the same commercial obligation twice? |
| [Safe](https://docs.safe.global/advanced/smart-account-guards) | Account guards around execution | How should a vault incorporate changing payment history and delayed review? |
| [Fireblocks](https://www.fireblocks.com/platforms/policy-engine/) | Enterprise transaction policy and approvals | Can outside reviewers qualify and leave publicly checkable ballots? |
| [Allora](https://docs.allora.network/) | Incentivized inference and forecasts | How should both missed stops and unnecessary holds affect rewards? |
| [Ritual](https://docs.ritual.net/) | Infrastructure for computational and AI workloads | Which payment invariants must survive a wrong inference? |
| [Phala](https://docs.phala.network/) | Trusted execution environments and attestation | Could a later deployment bind inference to a measured runtime? |
| [EigenLayer](https://docs.eigencloud.xyz/) | Operator services secured by restaking | What capital backs a guardian? No stake backs this pilot. |
| [Autonolas / Olas](https://olas.network/) | Agent services and coordination | Can an agent change the disposition of a specific escrowed bill? |
| [EZKL](https://docs.ezkl.xyz/) | Proofs of model computations | Would the cost and supported model justify verifying execution? |

The V12 contribution is the combination of vendor-specific payment history, a contract-enforced veto, exam-qualified ballots and separately assessed rewards in the same Soroban vault. Computation attestation, accurate books and independent operators are separate [trust questions](TRUST-MODEL.md).
