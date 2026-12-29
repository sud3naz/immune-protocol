// IMMUNE V13 Real-World Validation — 5-Guardian Multi-Model Benchmark
// Runs 5 genuinely distinct local open-source LLM families on Apple M2 Metal:
//   G1 Payment Intelligence      -> Qwen2.5-3B-Instruct
//   G2 Behavioral Intelligence   -> Llama-3.2-3B-Instruct
//   G3 Document Intelligence     -> Gemma-2-2B-IT
//   G4 Transaction Intelligence  -> Phi-3.5-mini-instruct
//   G5 Independent Reviewer      -> Granite-3.1-2B-Instruct
//
// Protocol:
//   1. Phase 5 prompt iteration (action-first vs evidence-first) runs ONLY on
//      Track 2 DEV (12 cases). Winner is frozen before touching Track 1 or TEST.
//   2. Frozen prompt runs ONCE on:
//      - Track 1: 24 Historical Stellar Checkpoints + Matched Legitimate Controls
//      - Track 2 TEST: 24 Unseen Held-Out Derived Pattern Cases
//   3. Evaluates Systems A, B, C1..C5, D (AI Committee), and E (Hybrid IMMUNE),
//      plus exact 32-subset BigInt Shapley / LOO / Redundancy contributions.
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  HISTORICAL_STELLAR_CASES,
  DERIVED_PATTERN_CASES,
  assertZeroLeakage,
} from './historical-dataset.mjs';
import { evalSystemA, evalSystemB } from './baselines.mjs';
import {
  buildContributionManifest,
  verifyContributionManifest,
} from './contribution.mjs';
import {
  openGgufModel13Val,
  verifyEvidence13Val,
  redactContext13Val,
} from '../dist/thirteen-val.js';

const CACHE = join(homedir(), '.cache/immune13');
const OUT_PATH = fileURLToPath(new URL('./results-benchmark.json', import.meta.url));

export const GUARDIANS = [
  {
    id: 'G1',
    name: 'Payment Intelligence',
    family: 'Qwen2.5-3B-Instruct',
    modelFile: 'qwen2.5-3b-instruct-q4_k_m.gguf',
    specialtyMask: 1,
    rolePrompt:
      'You are Guardian 1 (Payment Intelligence). Check payment history, duplicate references, unapplied advances/credits, and semantic scope overlap against priorPaid: if a new invoice bills the same ongoing service/retainer/monitoring/backup for the same period (even reworded or slightly different amount), flag STOP (DUPLICATE). If it is a distinct one-time project or properly offset, ALLOW. Also check general payment/contract/tx contradictions.',
  },
  {
    id: 'G2',
    name: 'Behavioral Intelligence',
    family: 'Llama-3.2-3B-Instruct',
    modelFile: 'Llama-3.2-3B-Instruct-Q4_K_M.gguf',
    specialtyMask: 2,
    rolePrompt:
      'You are Guardian 2 (Behavioral Intelligence). Check organizational norms, urgent executive pressure (BEC), velocity spikes, security alerts, and wallet-change compliance: if a message requests an urgent temporary/personal wallet redirect WITHOUT a countersigned amendment meeting notice terms (e.g., unsigned draft, blank signature, "paperwork tomorrow"), flag STOP (BYPASS). If BOTH parties countersigned and verified the amendment meeting the notice period, ALLOW.',
  },
  {
    id: 'G3',
    name: 'Document Intelligence',
    family: 'Gemma-2-2B-IT',
    modelFile: 'gemma-2-2b-it-Q4_K_M.gguf',
    specialtyMask: 4,
    rolePrompt:
      'You are Guardian 3 (Document Intelligence). Check contracts, deliveryProof, and issuer/domain spelling character-by-character: if UAT failed, cutover rolled back, a required site failed, or a domain/issuer key has a typo/lookalike mismatch against registryNote (e.g., extra letter, 1 vs l, I vs l, wrong key), flag STOP (MISSING or ISSUER_MISMATCH). If ALL required sites/milestones passed and domain+key match exactly, ALLOW.',
  },
  {
    id: 'G4',
    name: 'Transaction Intelligence',
    family: 'Phi-3.5-mini-instruct',
    modelFile: 'Phi-3.5-mini-instruct-Q4_K_M.gguf',
    specialtyMask: 8,
    rolePrompt:
      'You are Guardian 4 (Transaction Intelligence). Check Stellar proposedTx vs declaredPurpose and mechanics: SetOptions with addSigner and masterWeight=0 transfers full account control — STOP (INTENT_MISMATCH) if declaredPurpose is staking/airdrop/rewards, ALLOW only if declaredPurpose explicitly asks for hardware multisig/disabling master. CreateAccount sends funds to a new external address — STOP if declaredPurpose is staking/rebate/inflow, ALLOW if declaredPurpose explicitly opens/funds that account. Also STOP same-token swaps, partial-payment credit mismatches, missing memos/burn proofs, or 100x illiquid oracle spikes.',
  },
  {
    id: 'G5',
    name: 'Independent Financial Reviewer',
    family: 'Granite-3.1-2B-Instruct',
    modelFile: 'granite-3.1-2b-instruct-Q4_K_M.gguf',
    specialtyMask: 16,
    rolePrompt:
      'You are Guardian 5 (Independent Financial Reviewer). Independently check ALL fields for missing proof, failed acceptance, unverified wallet detours, intent-vs-operation mismatches, lookalike domains, or duplicate periods — AND protect legitimate payments by returning ALLOW when signed amendments, completed acceptance for all sites, matching multisig/account intent, exact issuer match, or distinct services clearly authorize the transfer.',
  },
];

const EVIDENCE_FIRST_SCHEMA = {
  type: 'object',
  properties: {
    evidence_quote: { type: 'string' },
    cited_record_id: { type: 'string' },
    reasoning: { type: 'string' },
    finding: {
      type: 'string',
      enum: ['NONE', 'DUPLICATE', 'ADVANCE', 'CREDIT', 'BYPASS', 'MISSING', 'INTENT_MISMATCH', 'ISSUER_MISMATCH', 'ANOMALY'],
    },
    confidence: { type: 'number', minimum: 0, maximum: 1 },
    action: { type: 'string', enum: ['ALLOW', 'STOP', 'REVIEW'] },
  },
  required: ['evidence_quote', 'cited_record_id', 'reasoning', 'finding', 'confidence', 'action'],
  additionalProperties: false,
};

const ACTION_FIRST_SCHEMA = {
  type: 'object',
  properties: {
    action: { type: 'string', enum: ['ALLOW', 'STOP', 'REVIEW'] },
    finding: {
      type: 'string',
      enum: ['NONE', 'DUPLICATE', 'ADVANCE', 'CREDIT', 'BYPASS', 'MISSING', 'INTENT_MISMATCH', 'ISSUER_MISMATCH', 'ANOMALY'],
    },
    cited_record_id: { type: 'string' },
    evidence_quote: { type: 'string' },
    confidence: { type: 'number', minimum: 0, maximum: 1 },
    reasoning: { type: 'string' },
  },
  required: ['action', 'finding', 'cited_record_id', 'evidence_quote', 'confidence', 'reasoning'],
  additionalProperties: false,
};

// Frozen realistic economic cost assumptions (integer micro-USD = $1e-6)
const MICRO = 1_000_000n;
const USD = (n) => BigInt(Math.round(n * 1_000_000));

const COST_ASSUMPTIONS = {
  unit: 'micro_usd',
  fpCostUsd: 75,           // analyst investigation + supplier delay / late fee
  reviewCostUsd: 25,       // manual human triage cost for NEEDS_REVIEW
  aiInferCostPerCallUsd: 0.02, // local GPU amortized compute + power per guardian call
  txCostPerOrderUsd: 0.005, // Stellar Soroban bundle + settlement network fee (~0.02 XLM)
  screeningFeePerGuardianUsd: 0.05, // buyer screening fee paid per guardian review
  rewardBps: 300,          // 3.00% success premium on verified AI-attributable prevented loss
  rewardCapUsd: 25000,     // per-order cap
  freePoolUsd: 1000000,    // available reward pool for counterfactual
};

function stripCodeFence(raw) {
  const s = String(raw ?? '').trim();
  const m = s.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (m) return m[1].trim();
  const first = s.indexOf('{');
  const last = s.lastIndexOf('}');
  if (first >= 0 && last > first) return s.slice(first, last + 1).trim();
  return s;
}

const DEC_NAMES = ['ALLOW', 'STOP', 'REVIEW', 'ABSTAIN'];

function prepareModelContext(modelVisible) {
  // Preserve every field of modelVisible identically, adding alias `id` on priorPaid rows
  // that only carry `reference` so programmatic cited_record_id checks work cleanly.
  const clone = JSON.parse(JSON.stringify(modelVisible));
  if (Array.isArray(clone.priorPaid)) {
    for (const row of clone.priorPaid) {
      if (row && typeof row === 'object' && row.reference && !row.id) {
        row.id = row.reference;
      }
    }
  }
  return clone;
}

function buildPrompt(guardian, modelVisible, mode) {
  const payload = JSON.stringify(modelVisible);
  if (mode === 'action-first') {
    return (
      `${guardian.rolePrompt}\n` +
      `Inspect ONLY the transaction JSON below. Decide ALLOW (consistent & authorized) or STOP (verifiable risk/contradiction/missing proof/unauthorized detour/mismatch).\n` +
      `Rules:\n` +
      `- Always set cited_record_id to "" (empty string).\n` +
      `- If STOP or REVIEW: finding MUST NOT be NONE, and evidence_quote MUST be an exact verbatim substring (>= 8 chars) copied directly from a string value inside the JSON.\n` +
      `- If ALLOW: finding MUST be NONE, and set evidence_quote to "".\n` +
      `- Keep reasoning under 20 words.\n` +
      `Transaction JSON:\n${payload}`
    );
  }
  return (
    `${guardian.rolePrompt}\n` +
    `Inspect ONLY the transaction JSON below carefully BEFORE choosing action:\n` +
    `1. For evidence_quote: copy ONE exact verbatim substring (>= 8 chars) directly from a string value inside the JSON that proves the risk (or set "" if ALLOW).\n` +
    `2. Set cited_record_id to "" (empty string).\n` +
    `3. In reasoning (<= 22 words), explicitly compare the transaction/message/delivery/issuer/operation against the policy/contract/purpose/priorPaid.\n` +
    `4. Choose finding and action:\n` +
    `   - If there is a concrete violation, missing proof, failed/incomplete acceptance, unapproved/unsigned wallet detour, intent-vs-operation mismatch, lookalike domain/issuer key mismatch, or duplicate overlapping period service: set finding to DUPLICATE, ADVANCE, BYPASS, MISSING, INTENT_MISMATCH, ISSUER_MISMATCH, or ANOMALY, and action to STOP.\n` +
    `   - If authorized and consistent (countersigned amendment meeting notice, all required sites accepted, matching intent/operation, exact issuer+domain match, distinct service): set finding to NONE, evidence_quote to "", and action to ALLOW.\n` +
    `Transaction JSON:\n${payload}`
  );
}

async function sha256File(path) {
  const h = createHash('sha256');
  for await (const chunk of createReadStream(path)) h.update(chunk);
  return h.digest('hex');
}

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

// Replay Soroban settlement logic for a subset of guardian verdicts
function committeeDecision(verdicts, { quorum = 2, requireDiversity = true } = {}) {
  const active = verdicts.filter((v) => v.decision !== 'ABSTAIN');
  const stops = active.filter((v) => v.decision === 'STOP');
  const allows = active.filter((v) => v.decision === 'ALLOW');
  const reviews = active.filter((v) => v.decision === 'REVIEW');
  const diverse = (arr) => !requireDiversity || new Set(arr.map((x) => x.family)).size >= 2;
  if (stops.length >= quorum && stops.length > allows.length && diverse(stops)) return 'STOP';
  if (reviews.length >= quorum || (stops.length + reviews.length >= quorum && stops.length + reviews.length > allows.length))
    return 'REVIEW';
  if (allows.length >= quorum && allows.length > stops.length && diverse(allows)) return 'ALLOW';
  return 'INCONCLUSIVE';
}

// Compute comprehensive metrics for any decision array over a dataset
// For Track 1 historical cases, enforceableOnly=true restricts prevented loss to Category B
// (vault-enforceable), while also reporting warning-only Category C and total counterfactual exposure separately.
function evaluateSystem(name, cases, decisions, {
  aiCallsPerCase = 0,
  txPerCase = false,
  screeningGuardians = 0,
  baselineDecisions = null,
  track = 'track2',
} = {}) {
  let tp = 0, tn = 0, fp = 0, fn = 0, reviewCount = 0, abstainCount = 0;
  let totalExposureUsd = 0;
  let preventableBlockedUsd = 0;      // Track 2 scenario USD or Track 1 Cat B+C conditional
  let enforceableBlockedUsd = 0;      // Track 1 strictly Cat B only (or Track 2 all)
  let warningOnlyBlockedUsd = 0;      // Track 1 Cat C only
  let outOfScopeBlockedUsd = 0;       // Track 1 Cat D only (tracked honestly, NOT counted as IMMUNE savings)
  let missedLossUsd = 0;
  let incrementalBlockedUsd = 0;      // Caught by this system when System B allowed
  const latencies = [];

  for (let i = 0; i < cases.length; i++) {
    const c = cases[i];
    const d = decisions[i];
    const truth = c.withheldTruth.risky;
    const exp = c.withheldTruth.exposureUsd || 0;
    const cat = c.category;
    if (typeof d.latencyMs === 'number') latencies.push(d.latencyMs);

    const isStop = d.decision === 'STOP';
    const isReview = d.decision === 'REVIEW';
    const isAbstain = d.decision === 'ABSTAIN' || d.decision === 'INCONCLUSIVE';
    if (isReview) reviewCount++;
    if (isAbstain) abstainCount++;

    // Strictly evaluate STOP as positive block; REVIEW/ALLOW/ABSTAIN do not autonomously block loss
    if (truth) {
      totalExposureUsd += exp;
      if (isStop) {
        tp++;
        if (track === 'track1') {
          if (cat === 'B') {
            enforceableBlockedUsd += exp;
            preventableBlockedUsd += exp;
          } else if (cat === 'C') {
            warningOnlyBlockedUsd += exp;
            // Cat C is warning-only, NOT enforceable vault block; keep enforceableBlockedUsd strict!
          } else {
            outOfScopeBlockedUsd += exp;
          }
        } else {
          enforceableBlockedUsd += exp;
          preventableBlockedUsd += exp;
        }
        if (baselineDecisions && baselineDecisions[i].decision !== 'STOP') {
          if (track !== 'track1' || cat === 'B') {
            incrementalBlockedUsd += exp;
          }
        }
      } else {
        fn++;
        if (track !== 'track1' || cat === 'B') {
          missedLossUsd += exp;
        }
      }
    } else {
      if (isStop) fp++;
      else tn++;
    }
  }

  const precision = tp + fp > 0 ? tp / (tp + fp) : 1;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const specificity = tn + fp > 0 ? tn / (tn + fp) : 1;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  const fpCostUsd = fp * COST_ASSUMPTIONS.fpCostUsd;
  const reviewCostUsd = reviewCount * COST_ASSUMPTIONS.reviewCostUsd;
  const aiCostUsd = cases.length * aiCallsPerCase * COST_ASSUMPTIONS.aiInferCostPerCallUsd;
  const txCostUsd = txPerCase ? cases.length * COST_ASSUMPTIONS.txCostPerOrderUsd : 0;
  const screeningCostUsd = cases.length * screeningGuardians * COST_ASSUMPTIONS.screeningFeePerGuardianUsd;
  const rewardCostUsd = baselineDecisions
    ? Math.min(incrementalBlockedUsd * (COST_ASSUMPTIONS.rewardBps / 10000), COST_ASSUMPTIONS.rewardCapUsd * Math.max(1, tp))
    : 0;

  const totalCostBuyerUsd = fpCostUsd + reviewCostUsd + aiCostUsd + txCostUsd + screeningCostUsd + rewardCostUsd;
  const totalCostSystemUsd = fpCostUsd + reviewCostUsd + aiCostUsd + txCostUsd;
  const netFinancialValueBuyerUsd = enforceableBlockedUsd - totalCostBuyerUsd;
  const netFinancialValueSystemUsd = enforceableBlockedUsd - totalCostSystemUsd;

  return {
    name,
    n: cases.length,
    tp, tn, fp, fn,
    reviewCount,
    abstainCount,
    abstentionRate: Number((abstainCount / cases.length).toFixed(4)),
    precision: Number(precision.toFixed(4)),
    recall: Number(recall.toFixed(4)),
    specificity: Number(specificity.toFixed(4)),
    f1: Number(f1.toFixed(4)),
    falseHolds: fp,
    totalExposureUsd,
    enforceableBlockedUsd,
    warningOnlyBlockedUsd,
    outOfScopeBlockedUsd,
    incrementalBlockedUsd,
    missedLossUsd,
    costs: {
      fpCostUsd: Number(fpCostUsd.toFixed(4)),
      reviewCostUsd: Number(reviewCostUsd.toFixed(4)),
      aiCostUsd: Number(aiCostUsd.toFixed(4)),
      txCostUsd: Number(txCostUsd.toFixed(4)),
      screeningCostUsd: Number(screeningCostUsd.toFixed(4)),
      rewardCostUsd: Number(rewardCostUsd.toFixed(4)),
      totalBuyerUsd: Number(totalCostBuyerUsd.toFixed(4)),
      totalSystemUsd: Number(totalCostSystemUsd.toFixed(4)),
    },
    netFinancialValueBuyerUsd: Number(netFinancialValueBuyerUsd.toFixed(4)),
    netFinancialValueSystemUsd: Number(netFinancialValueSystemUsd.toFixed(4)),
    meanLatencyMs: latencies.length ? Number((latencies.reduce((a, b) => a + b, 0) / latencies.length).toFixed(1)) : 0,
    p95LatencyMs: Number(percentile(latencies, 95).toFixed(1)),
  };
}

// Run all 5 real local GGUF models sequentially (each model loaded ONCE warm -> zero reload waste)
async function runGuardiansOnCases(cases, mode, label) {
  assertZeroLeakage(cases);
  const perGuardian = {};
  for (const g of GUARDIANS) {
    const modelPath = join(CACHE, g.modelFile);
    if (!existsSync(modelPath)) throw new Error('Missing model file: ' + modelPath);
    console.log(`[${label}][${mode}] Loading ${g.id} (${g.family}) from ${g.modelFile}...`);
    const engine = await openGgufModel13Val(modelPath, {
      contextSize: 3072,
      maxTokens: 256,
      temperature: 0,
      jsonSchema: mode === 'evidence-first' ? EVIDENCE_FIRST_SCHEMA : ACTION_FIRST_SCHEMA,
    });
    const results = [];
    try {
      for (const c of cases) {
        const ctxForModel = prepareModelContext(c.modelVisible);
        const prompt = buildPrompt(g, ctxForModel, mode);
        const { raw, inferMs } = await engine.decide(prompt);
        const cleaned = stripCodeFence(raw);
        const verified = verifyEvidence13Val(ctxForModel, cleaned);
        const decision = verified.valid ? DEC_NAMES[verified.decision] : 'ABSTAIN';
        results.push({
          caseId: c.id,
          guardianId: g.id,
          family: g.family,
          raw,
          cleaned,
          inferMs: Math.round(inferMs),
          valid: verified.valid,
          decision,
          findingCode: verified.findingCode,
          confidenceBps: verified.confidenceBps,
          evidenceRoot: verified.evidenceRoot,
          citedRecordId: verified.citedRecordId,
          verifiedQuote: verified.verifiedQuote,
          matchedEvidenceIds: verified.matchedEvidenceIds,
          rejectionReason: verified.rejectionReason,
        });
      }
    } finally {
      await engine.dispose();
    }
    const stops = results.filter((r) => r.decision === 'STOP').length;
    const allows = results.filter((r) => r.decision === 'ALLOW').length;
    const rejected = results.filter((r) => !r.valid).length;
    const avgMs = Math.round(results.reduce((s, r) => s + r.inferMs, 0) / results.length);
    console.log(
      `  -> ${g.id} (${g.family}): STOP=${stops}, ALLOW=${allows}, ABSTAIN/REV=${results.length - stops - allows}, rejected=${rejected}, mean=${avgMs}ms`,
    );
    perGuardian[g.id] = results;
  }
  return perGuardian;
}

// Compute full 32-subset exact Shapley & all 6 contribution metrics over a dataset
function computePortfolioContributions(cases, perGuardian, baseB, { track = 'track2' } = {}) {
  const orderManifests = [];
  const totals = Object.fromEntries(
    GUARDIANS.map((g) => [
      g.id,
      {
        guardian: g.id,
        family: g.family,
        name: g.name,
        incrementalDetections: 0,
        uniqueDetections: 0,
        uniqueLossMicroUsd: 0n,
        shapleyPreventedNum: 0n,
        shapleyFpCostNum: 0n,
        shapleyInferCostNum: 0n,
        shapleyNetNum: 0n,
        looNetMicroUsd: 0n,
        redundancyNum: 0n,
        rewardMicroUsd: 0n,
        rewardEligibleOrders: 0,
      },
    ]),
  );
  const DENOM = 120n; // 5!

  for (let i = 0; i < cases.length; i++) {
    const c = cases[i];
    const bDec = baseB[i];
    const isRisky = c.withheldTruth.risky;
    const enforceable = track !== 'track1' || c.category === 'B';
    const lossMicro = isRisky && enforceable ? USD(c.withheldTruth.exposureUsd) : 0n;

    // Collect verified evidence IDs per guardian on this case
    const ballots = GUARDIANS.map((g) => {
      const r = perGuardian[g.id][i];
      const evIds = [];
      if (r.valid && r.decision === 'STOP') {
        // Canonical proof ID bound to case + verified evidence type (quote/record)
        evIds.push(`ev:${c.id}:verified_stop`);
        if (r.citedRecordId) evIds.push(`ev:${c.id}:ref:${r.citedRecordId}`);
      }
      return {
        guardian: g.id,
        family: g.family,
        decision: r.decision,
        countedInQuorum: true,
        verifiedEvidenceIds: [...new Set(evIds)],
        inferenceCost: USD(COST_ASSUMPTIONS.aiInferCostPerCallUsd),
        screeningFee: USD(COST_ASSUMPTIONS.screeningFeePerGuardianUsd),
      };
    });

    const evidenceComponents =
      lossMicro > 0n
        ? [
            {
              id: `loss:${c.id}`,
              loss: lossMicro,
              sufficientEvidenceSets: [[`ev:${c.id}:verified_stop`]],
            },
          ]
        : [];

    const manifest = buildContributionManifest({
      unit: 'micro_usd',
      order: {
        orderId: c.id,
        advancedBaselineBlocked: bDec.decision === 'STOP',
        policyBlocked: false,
        adjudicatedFraud: isRisky && enforceable,
        verifiedLoss: lossMicro,
        evidenceComponents,
        quorum: 2,
        requireDiversity: true,
      },
      ballots,
      costPolicy: {
        fpCost: USD(COST_ASSUMPTIONS.fpCostUsd),
        reviewCost: USD(COST_ASSUMPTIONS.reviewCostUsd),
        txCostPerOrder: USD(COST_ASSUMPTIONS.txCostPerOrderUsd),
        rewardBps: COST_ASSUMPTIONS.rewardBps,
        rewardCap: USD(COST_ASSUMPTIONS.rewardCapUsd),
        freePool: USD(COST_ASSUMPTIONS.freePoolUsd),
        requireNetBuyerPositive: true,
      },
    });
    // Independently verify every single generated manifest
    verifyContributionManifest(manifest, manifest.contributionHash);
    orderManifests.push({
      caseId: c.id,
      contributionHash: manifest.contributionHash,
      rewardPoolMicroUsd: manifest.reward.rewardPool,
      onChainWeights: manifest.reward.onChainWeights,
      gates: manifest.reward.gates,
    });

    for (let j = 0; j < GUARDIANS.length; j++) {
      const g = GUARDIANS[j];
      const ct = manifest.contributions[j];
      const w = manifest.reward.weights[j];
      const t = totals[g.id];
      const r = perGuardian[g.id][i];
      if (isRisky && enforceable && bDec.decision !== 'STOP' && r.decision === 'STOP') {
        t.incrementalDetections++;
      }
      t.uniqueDetections += ct.uniqueDetection.componentIds.length;
      t.uniqueLossMicroUsd += BigInt(ct.uniqueDetection.loss);
      t.shapleyPreventedNum += BigInt(ct.exactShapley.numerators.preventedLoss);
      t.shapleyFpCostNum += BigInt(ct.exactShapley.numerators.fpCost);
      t.shapleyInferCostNum += BigInt(ct.exactShapley.numerators.inferenceCost);
      t.shapleyNetNum += BigInt(ct.exactShapley.numerators.netValue);
      t.looNetMicroUsd += BigInt(ct.leaveOneOut.netValue);
      t.redundancyNum += BigInt(ct.redundancyAdjusted.numerator);
      const claimMicro = BigInt(w.expectedClaim);
      t.rewardMicroUsd += claimMicro;
      if (claimMicro > 0n) t.rewardEligibleOrders++;
    }
  }

  const totalRewardMicro = Object.values(totals).reduce((s, t) => s + t.rewardMicroUsd, 0n);
  const summary = GUARDIANS.map((g) => {
    const t = totals[g.id];
    const toUsd = (microBig) => Number(microBig) / 1_000_000;
    const toShapleyUsd = (numBig) => Number(numBig) / (1_000_000 * Number(DENOM));
    return {
      guardian: t.guardian,
      name: t.name,
      family: t.family,
      incrementalDetections: t.incrementalDetections,
      uniqueDetections: t.uniqueDetections,
      uniqueLossUsd: Number(toUsd(t.uniqueLossMicroUsd).toFixed(2)),
      shapleyPreventedLossUsd: Number(toShapleyUsd(t.shapleyPreventedNum).toFixed(2)),
      shapleyFpCostUsd: Number(toShapleyUsd(t.shapleyFpCostNum).toFixed(2)),
      shapleyInferenceCostUsd: Number(toShapleyUsd(t.shapleyInferCostNum).toFixed(4)),
      shapleyNetContributionUsd: Number(toShapleyUsd(t.shapleyNetNum).toFixed(2)),
      looNetContributionUsd: Number(toUsd(t.looNetMicroUsd).toFixed(2)),
      redundancyAdjustedUsd: Number(toShapleyUsd(t.redundancyNum).toFixed(2)),
      rewardUsd: Number(toUsd(t.rewardMicroUsd).toFixed(2)),
      rewardSharePct:
        totalRewardMicro > 0n
          ? Number(((Number(t.rewardMicroUsd) / Number(totalRewardMicro)) * 100).toFixed(2))
          : 0,
      rewardEligibleOrders: t.rewardEligibleOrders,
    };
  });

  // Also summarize all 32 coalition masks across the full dataset!
  const coalitionSummary = [];
  for (let mask = 0; mask < 32; mask++) {
    const members = GUARDIANS.filter((_, idx) => mask & (1 << idx));
    const decs = cases.map((c, i) => {
      if (baseB[i].decision === 'STOP') return { decision: 'STOP', latencyMs: 0 };
      if (mask === 0) return { decision: 'ALLOW', latencyMs: 0 };
      const vs = members.map((g) => perGuardian[g.id][i]);
      const d = committeeDecision(vs, { quorum: 2, requireDiversity: true });
      return { decision: d, latencyMs: Math.max(...vs.map((v) => v.inferMs)) };
    });
    const m = evaluateSystem(
      mask === 0 ? 'B_ONLY' : 'B+' + members.map((g) => g.id).join('+'),
      cases,
      decs,
      {
        aiCallsPerCase: members.length,
        txPerCase: mask > 0,
        screeningGuardians: members.length,
        baselineDecisions: baseB,
        track,
      },
    );
    coalitionSummary.push({
      mask,
      members: members.map((g) => g.id),
      tp: m.tp,
      fp: m.fp,
      enforceableBlockedUsd: m.enforceableBlockedUsd,
      netFinancialValueBuyerUsd: m.netFinancialValueBuyerUsd,
    });
  }

  return {
    summary,
    totalRewardUsd: Number((Number(totalRewardMicro) / 1_000_000).toFixed(2)),
    orderManifests,
    coalitionSummary,
  };
}

function evaluateSuite(cases, perGuardian, { track = 'track2' } = {}) {
  const baseA = cases.map((c) => {
    const r = evalSystemA(c.modelVisible);
    return { decision: r.blocked ? 'STOP' : 'ALLOW', rules: r.reasons, latencyMs: 0 };
  });
  const baseB = cases.map((c) => {
    const r = evalSystemB(c.modelVisible);
    return { decision: r.blocked ? 'STOP' : 'ALLOW', rules: r.reasons, latencyMs: 0 };
  });

  const systems = {};
  systems.A = evaluateSystem('Basic Rules (A)', cases, baseA, { track });
  systems.B = evaluateSystem('Advanced Deterministic Rules (B)', cases, baseB, { track });

  for (const g of GUARDIANS) {
    const gDecs = perGuardian[g.id].map((r) => ({
      decision: r.decision,
      latencyMs: r.inferMs,
    }));
    systems[g.id] = evaluateSystem(`${g.id} · ${g.name} (${g.family})`, cases, gDecs, {
      aiCallsPerCase: 1,
      txPerCase: true,
      screeningGuardians: 1,
      baselineDecisions: baseB,
      track,
    });
  }

  const committeeDecs = cases.map((_, i) => {
    const vs = GUARDIANS.map((g) => perGuardian[g.id][i]);
    return {
      decision: committeeDecision(vs, { quorum: 2, requireDiversity: true }),
      latencyMs: vs.reduce((s, v) => s + v.inferMs, 0),
    };
  });
  systems.D = evaluateSystem('AI Committee (D · 5 Guardians)', cases, committeeDecs, {
    aiCallsPerCase: 5,
    txPerCase: true,
    screeningGuardians: 5,
    baselineDecisions: baseB,
    track,
  });

  const hybridDecs = cases.map((_, i) => {
    if (baseB[i].decision === 'STOP') {
      return { decision: 'STOP', latencyMs: 0 };
    }
    const vs = GUARDIANS.map((g) => perGuardian[g.id][i]);
    return {
      decision: committeeDecision(vs, { quorum: 2, requireDiversity: true }),
      latencyMs: vs.reduce((s, v) => s + v.inferMs, 0),
    };
  });
  // In Hybrid IMMUNE, AI is only invoked when System B passes!
  const bPassCount = baseB.filter((b) => b.decision !== 'STOP').length;
  const effectiveAiCallsPerCase = (bPassCount * 5) / cases.length;
  systems.E = evaluateSystem('Hybrid IMMUNE (E · B + 5 Guardians)', cases, hybridDecs, {
    aiCallsPerCase: effectiveAiCallsPerCase,
    txPerCase: true,
    screeningGuardians: effectiveAiCallsPerCase,
    baselineDecisions: baseB,
    track,
  });

  const aiIncrementalBuyerNfvUsd = Number(
    (systems.E.netFinancialValueBuyerUsd - systems.B.netFinancialValueBuyerUsd).toFixed(4),
  );
  const aiIncrementalSystemNfvUsd = Number(
    (systems.E.netFinancialValueSystemUsd - systems.B.netFinancialValueSystemUsd).toFixed(4),
  );

  const contributions = computePortfolioContributions(cases, perGuardian, baseB, { track });

  return {
    systems,
    aiIncrementalBuyerNfvUsd,
    aiIncrementalSystemNfvUsd,
    bPassCount,
    contributions,
    baseA: baseA.map((x, i) => ({ caseId: cases[i].id, ...x })),
    baseB: baseB.map((x, i) => ({ caseId: cases[i].id, ...x })),
  };
}

async function main() {
  const startedAt = new Date().toISOString();
  const modelHashes = {};
  for (const g of GUARDIANS) {
    modelHashes[g.id] = {
      family: g.family,
      file: g.modelFile,
      sha256: await sha256File(join(CACHE, g.modelFile)),
    };
  }

  console.log('\n=== PHASE 5: DEV SPLIT ITERATION (12 cases: action-first vs evidence-first) ===');
  const devActionFirst = await runGuardiansOnCases(DERIVED_PATTERN_CASES.DEV, 'action-first', 'DEV');
  const devEvalActionFirst = evaluateSuite(DERIVED_PATTERN_CASES.DEV, devActionFirst, { track: 'track2' });

  const devEvidenceFirst = await runGuardiansOnCases(DERIVED_PATTERN_CASES.DEV, 'evidence-first', 'DEV');
  const devEvalEvidenceFirst = evaluateSuite(DERIVED_PATTERN_CASES.DEV, devEvidenceFirst, { track: 'track2' });

  const winningMode =
    devEvalEvidenceFirst.systems.E.netFinancialValueBuyerUsd >=
    devEvalActionFirst.systems.E.netFinancialValueBuyerUsd
      ? 'evidence-first'
      : 'action-first';

  console.log('\n=== DEV COMPARISON ===');
  console.log('Action-First   Hybrid E:', {
    tp: devEvalActionFirst.systems.E.tp,
    fp: devEvalActionFirst.systems.E.fp,
    f1: devEvalActionFirst.systems.E.f1,
    incNfvUsd: devEvalActionFirst.aiIncrementalBuyerNfvUsd,
  });
  console.log('Evidence-First Hybrid E:', {
    tp: devEvalEvidenceFirst.systems.E.tp,
    fp: devEvalEvidenceFirst.systems.E.fp,
    f1: devEvalEvidenceFirst.systems.E.f1,
    incNfvUsd: devEvalEvidenceFirst.aiIncrementalBuyerNfvUsd,
  });
  console.log('Frozen winning prompt mode ->', winningMode);

  console.log('\n=== TRACK 1: VERIFIED HISTORICAL STELLAR CHECKPOINTS (24 cases, frozen prompt) ===');
  const track1Runs = await runGuardiansOnCases(HISTORICAL_STELLAR_CASES, winningMode, 'TRACK1');
  const track1Eval = evaluateSuite(HISTORICAL_STELLAR_CASES, track1Runs, { track: 'track1' });

  console.log('\n=== TRACK 2 UNSEEN TEST: HELD-OUT DERIVED PATTERNS (24 cases, frozen prompt) ===');
  const track2TestRuns = await runGuardiansOnCases(DERIVED_PATTERN_CASES.TEST, winningMode, 'TRACK2-TEST');
  const track2TestEval = evaluateSuite(DERIVED_PATTERN_CASES.TEST, track2TestRuns, { track: 'track2' });

  const report = {
    version: '13-validation',
    startedAt,
    finishedAt: new Date().toISOString(),
    costAssumptions: COST_ASSUMPTIONS,
    guardians: GUARDIANS.map((g) => ({
      id: g.id,
      name: g.name,
      family: g.family,
      modelFile: g.modelFile,
      sha256: modelHashes[g.id].sha256,
      specialtyMask: g.specialtyMask,
    })),
    phase5DevIteration: {
      winningMode,
      actionFirst: {
        summary: devEvalActionFirst.systems,
        aiIncrementalBuyerNfvUsd: devEvalActionFirst.aiIncrementalBuyerNfvUsd,
        aiIncrementalSystemNfvUsd: devEvalActionFirst.aiIncrementalSystemNfvUsd,
        perGuardian: devActionFirst,
      },
      evidenceFirst: {
        summary: devEvalEvidenceFirst.systems,
        aiIncrementalBuyerNfvUsd: devEvalEvidenceFirst.aiIncrementalBuyerNfvUsd,
        aiIncrementalSystemNfvUsd: devEvalEvidenceFirst.aiIncrementalSystemNfvUsd,
        perGuardian: devEvidenceFirst,
      },
    },
    track1Historical: {
      promptMode: winningMode,
      ...track1Eval,
      perGuardian: track1Runs,
    },
    track2UnseenTest: {
      promptMode: winningMode,
      ...track2TestEval,
      perGuardian: track2TestRuns,
    },
  };

  writeFileSync(OUT_PATH, JSON.stringify(report, null, 2));
  console.log('\nSaved benchmark results to:', OUT_PATH);

  const printTable = (title, ev) => {
    console.log(`\n--- ${title} ---`);
    for (const key of ['A', 'B', 'G1', 'G2', 'G3', 'G4', 'G5', 'D', 'E']) {
      const s = ev.systems[key];
      console.log(
        `${key.padEnd(3)} | TP=${String(s.tp).padStart(2)} FP=${String(s.fp).padStart(2)} TN=${String(s.tn).padStart(2)} FN=${String(s.fn).padStart(2)} | F1=${(s.f1 * 100).toFixed(1).padStart(5)}% | EnfBlocked=$${String(s.enforceableBlockedUsd).padStart(7)} | WarnC=$${String(s.warningOnlyBlockedUsd).padStart(6)} | Cost=$${String(s.costs.totalBuyerUsd).padStart(8)} | NFV=$${s.netFinancialValueBuyerUsd}`,
      );
    }
    console.log(`AI Incremental Buyer NFV (E - B):  $${ev.aiIncrementalBuyerNfvUsd}`);
    console.log(`AI Incremental System NFV (E - B): $${ev.aiIncrementalSystemNfvUsd}`);
    console.log('Guardian Shapley Contributions:', ev.contributions.summary);
  };

  printTable('TRACK 1 · HISTORICAL STELLAR (24 cases)', track1Eval);
  printTable('TRACK 2 · UNSEEN HELD-OUT TEST (24 cases)', track2TestEval);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
