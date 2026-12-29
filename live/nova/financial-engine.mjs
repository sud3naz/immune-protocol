import { createHash } from 'node:crypto';
import { evalSystemB } from '../v13-val/baselines.mjs';
import { buildContributionManifest, canonicalJSON } from '../v13-val/contribution.mjs';
import { SIMULATED_CORPORATE_TREASURY } from './scenarios.mjs';

// Preserve B's existing 1% near-match check as well as exact equality.
// Documentary amounts (including legal notices) are not posted balances.
export function evalNovaDeterministicB(scenario) {
  const { netObligationAfterAdvancesAndCredits: ignored, ...input } = scenario.modelVisible ?? scenario;
  if (input.unappliedAdvance == null && input.postedCredits == null) delete input.invoiceAmount;
  else input.invoiceAmount ??= input.amount;
  return evalSystemB(input);
}

export function computeContractOvercharge(priorAmount, billedAmount, maxIncreaseBps = 500) {
  if (![priorAmount, billedAmount, maxIncreaseBps].every(x => Number.isSafeInteger(x) && x >= 0))
    throw new RangeError('Expected unsigned integer contract amounts and basis points');
  const ceiling = BigInt(priorAmount) * (10000n + BigInt(maxIncreaseBps)) / 10000n;
  const legitimateObligation = ceiling < BigInt(billedAmount) ? Number(ceiling) : billedAmount;
  return { legitimateObligation, preventableExcess: billedAmount - legitimateObligation };
}

// Same simulated buyer assumptions as the V13 validation benchmark. No
// payment, reward or network fee here constitutes a verified Testnet transfer.
export const NOVA_COST_POLICY = {
  unit: SIMULATED_CORPORATE_TREASURY,
  fpCostUsd: 75, reviewCostUsd: 25, aiInferCostPerCallUsd: 0.02,
  txCostPerOrderUsd: 0.005, screeningFeePerGuardianUsd: 0.05,
  rewardBps: 300, rewardCapUsd: 25000, freePoolUsd: 1000000,
  quorum: 2, requireDiversity: true,
};

function micro(usd) {
  const value = Math.round(usd * 1e6);
  if (!Number.isSafeInteger(value) || value < 0 || value / 1e6 !== usd)
    throw new RangeError('Expected unsigned simulated USD with at most six decimals');
  return BigInt(value);
}
const dollars = value => Number(value) / 1e6;
const sum = values => values.reduce((a, b) => a + b, 0n);

function ballot(raw, index, policy) {
  const v = raw.verified ?? raw;
  const decision = v.valid === false ? 'ABSTAIN' : typeof v.decision === 'number'
    ? ['ALLOW', 'STOP', 'REVIEW', 'ABSTAIN'][v.decision] : v.decision ?? v.action;
  const confidenceBps = v.confidenceBps ?? Math.round((v.confidence ?? 0) * 10000);
  if (!Number.isInteger(confidenceBps) || confidenceBps < 0 || confidenceBps > 10000)
    throw new RangeError('Invalid confidence');
  // Evidence IDs must come from verification, never from the answer key or
  // an unverified model citation. ALLOWs cannot supply proofs for a STOP.
  const ids = v.verifiedEvidenceIds ?? v.matchedEvidenceIds ?? [];
  // A REVIEW can identify an exposure, but cannot independently earn a STOP reward.
  const verifiedEvidenceIds = decision === 'STOP' ? ids : [];
  const reviewEvidenceIds = decision === 'REVIEW' ? ids : [];
  // An explicit order-wide inference budget is split to the micro-dollar,
  // assigning any remainder in roster order.
  const total = policy.inferenceCostUsd == null ? null : micro(policy.inferenceCostUsd);
  const inferenceCost = total == null ? micro(raw.inferenceCostUsd ?? policy.aiInferCostPerCallUsd)
    : total / 5n + (BigInt(index) < total % 5n ? 1n : 0n);
  const guardian = raw.guardian ?? raw.address ?? raw.id ?? 'G' + (index + 1);
  return {
    guardian, family: raw.family ?? 'unknown', decision, confidenceBps,
    countedInQuorum: decision !== 'ABSTAIN' && (raw.countedInQuorum ?? true),
    verifiedEvidenceIds, reviewEvidenceIds, inferenceCost,
    screeningFee: micro(raw.screeningFeeUsd ?? policy.screeningFeePerGuardianUsd),
  };
}

// A five-player permutation has k! (4-k)! occurrences of each predecessor
// set of size k. Recompute all affected games on the NOVA rows. Evidence
// diagnostics from V13Val remain valid because coverage is unchanged.
function attributeNova(rows, original) {
  const weights = [24n, 6n, 4n, 6n, 24n];
  return original.map((entry, i) => {
    const bit = 1 << i;
    const numerators = Object.fromEntries(Object.keys(entry.exactShapley.numerators).map(k => [k, 0n]));
    const deltas = [];
    for (const before of rows) {
      if (before.mask & bit) continue;
      const after = rows[before.mask | bit];
      const size = before.mask.toString(2).split('1').length - 1;
      for (const key of Object.keys(numerators))
        numerators[key] += weights[size] * (BigInt(after[key]) - BigInt(before[key]));
      deltas.push(BigInt(after.netValue) - BigInt(before.netValue));
    }
    const without = rows[31 ^ bit];
    return { ...entry, exactShapley: { numerators, denominator: 120n },
      leaveOneOut: {
        netValue: BigInt(rows[31].netValue) - BigInt(without.netValue),
        preventedLoss: BigInt(rows[31].preventedLoss) - BigInt(without.preventedLoss),
      },
      marginalFinancialValue: {
        min: deltas.reduce((a, b) => a < b ? a : b), max: deltas.reduce((a, b) => a > b ? a : b),
        meanNumerator: sum(deltas), meanDenominator: 16n, pivotalCount: deltas.filter(d => d !== 0n).length,
      },
    };
  });
}

// V13Val's reward gate only accepts AI_STOPPED. NOVA additionally accepts
// an adjudicated escalation with verified evidence and positive buyer gain.
function novaReward({ ballots, order, costPolicy: p }, full, contributions) {
  const gain = BigInt(full.preventedLoss); // baseline holds never enter this extension
  const capped = [gain * BigInt(p.rewardBps) / 10000n, BigInt(p.rewardCap), BigInt(p.freePool)]
    .reduce((a, b) => a < b ? a : b);
  const weights = contributions.map(({ guardian, exactShapley }, i) => {
    const b = ballots[i];
    const { netValue, preventedLoss } = exactShapley.numerators;
    const eligible = b.countedInQuorum && b.decision === 'STOP' && netValue > 0n && preventedLoss > 0n &&
      b.verifiedEvidenceIds.some(id => full.relevantEvidenceIds.includes(id));
    return { guardian, score: eligible ? netValue : 0n, bps: 0n, remainder: 0n };
  });
  const totalScore = sum(weights.map(w => w.score));
  const gates = {
    stoppedOrEscalated: full.outcome === 'AI_STOPPED' || full.highConfidenceReview,
    adjudicatedFraud: order.adjudicatedFraud, policyPassed: !order.advancedBaselineBlocked && !order.policyBlocked,
    incrementalPrevention: gain > 0n, positiveNet: BigInt(full.netValue) > 0n, funded: capped > 0n,
    buyerPositive: !p.requireNetBuyerPositive || BigInt(full.netValue) > capped, positiveScore: totalScore > 0n,
  };
  const rewardPool = Object.values(gates).every(Boolean) ? capped : 0n;
  if (rewardPool) {
    for (const w of weights) {
      w.bps = w.score * 10000n / totalScore;
      w.remainder = w.score * 10000n % totalScore;
    }
    const ranked = [...weights].sort((a, b) => a.remainder === b.remainder
      ? (a.guardian < b.guardian ? -1 : 1) : a.remainder > b.remainder ? -1 : 1);
    const left = 10000n - sum(weights.map(w => w.bps));
    for (const w of ranked.slice(0, Number(left))) w.bps++;
  }
  for (const w of weights) w.expectedClaim = rewardPool * w.bps / 10000n;
  const onChainWeights = weights.filter(w => w.bps > 0n)
    .map(w => ({ guardian: w.guardian, weight_bps: Number(w.bps) }));
  return { eligibleIncrementalLoss: gain, gates, totalScore, rewardPool, weights, onChainWeights,
    roundingDust: rewardPool - sum(weights.map(w => w.expectedClaim)) };
}

function novaManifest(snapshot) {
  const base = buildContributionManifest(snapshot);
  const { input } = base;
  const high = input.ballots.reduce((mask, b, i) => b.countedInQuorum &&
    b.decision === 'STOP' && b.confidenceBps >= 8000 ? mask | (1 << i) : mask, 0);
  if (!high || input.order.advancedBaselineBlocked || input.order.policyBlocked) return base;

  const coalitions = base.coalitions.map(row => {
    if (!(row.mask & high) || row.outcome === 'AI_STOPPED') return row;
    const reviewCost = BigInt(input.costPolicy.reviewCost);
    const preventedLoss = input.order.adjudicatedFraud && row.coveredComponentIds.length
      ? BigInt(input.order.verifiedLoss) : 0n;
    const delta = preventedLoss - reviewCost + BigInt(row.reviewCost);
    return { ...row, outcome: 'NEEDS_REVIEW', highConfidenceReview: true, reviewCost, preventedLoss,
      systemValue: BigInt(row.systemValue) + delta, buyerValue: BigInt(row.buyerValue) + delta,
      netValue: BigInt(row.netValue) + delta };
  });
  const contributions = attributeNova(coalitions, base.contributions);
  const reward = novaReward(input, coalitions.at(-1), contributions);
  // Never reuse a V13Val digest after changing coalition outcomes.
  const json = canonicalJSON({ domain: 'IMMUNE13_NOVA_CONTRIBUTION_V1',
    baseContributionHash: base.contributionHash, input, coalitions, contributions, reward });
  return { ...JSON.parse(json), contributionHash: createHash('sha256').update(json).digest('hex') };
}

export function evaluateNovaFinancials(scenario, deterministicResult, guardianDecisions, costPolicy = {}) {
  const { modelVisible: visible, withheldTruth: truth } = scenario;
  const p = { ...NOVA_COST_POLICY, ...costPolicy };
  if (visible.currency !== SIMULATED_CORPORATE_TREASURY || p.unit !== SIMULATED_CORPORATE_TREASURY)
    throw new Error('Mixed monetary units');
  if (guardianDecisions.length !== 5) throw new RangeError('Expected five Guardian ballots');
  const baseline = deterministicResult ?? evalNovaDeterministicB(scenario);
  const deterministicDetected = baseline.blocked ?? (baseline.decision === 'STOP');
  const requestedPaymentUsd = visible.amount;
  const { legitimateObligation, preventableExcess } = truth.lossType === 'CONTRACT_OVERCHARGE'
    ? computeContractOvercharge(visible.priorPaid.at(-1).amount, requestedPaymentUsd, truth.maxIncreaseBps)
    : { legitimateObligation: truth.legitimateObligationUsd, preventableExcess: truth.preventableLossUsd };
  const financialExposureUsd = requestedPaymentUsd - legitimateObligation;
  const loss = micro(preventableExcess);
  const contributionManifest = novaManifest({
    unit: 'SIMULATED_CORPORATE_TREASURY_MICRO_USD',
    order: { id: scenario.id, advancedBaselineBlocked: deterministicDetected, policyBlocked: false,
      adjudicatedFraud: p.adjudicatedFraud ?? truth.risky, verifiedLoss: loss,
      evidenceComponents: loss ? [{ id: 'loss:' + scenario.id, loss, sufficientEvidenceSets: [[truth.evidenceId]] }] : [],
      quorum: p.quorum, requireDiversity: p.requireDiversity },
    ballots: guardianDecisions.map((v, i) => ballot(v, i, p)),
    costPolicy: { fpCost: micro(p.fpCostUsd), reviewCost: micro(p.reviewCostUsd),
      txCostPerOrder: micro(p.blockchainFeeUsd ?? p.txCostPerOrderUsd), rewardBps: p.rewardBps,
      rewardCap: micro(p.rewardCapUsd), freePool: micro(p.freePoolUsd), requireNetBuyerPositive: true },
  });
  const { coalitions, reward } = contributionManifest;
  const full = coalitions.at(-1);
  const net = BigInt(full.buyerValue) - BigInt(reward.rewardPool);
  const advanced = BigInt(coalitions[0].buyerValue);
  const prevented = dollars(full.preventedLoss);
  const aiIncrementalDetected = !deterministicDetected && truth.risky && contributionManifest.input.order.adjudicatedFraud &&
    (full.outcome === 'AI_STOPPED' || full.outcome === 'NEEDS_REVIEW') &&
    contributionManifest.input.ballots.some(b => b.countedInQuorum &&
      (b.verifiedEvidenceIds.includes(truth.evidenceId) || b.reviewEvidenceIds.includes(truth.evidenceId)));
  return {
    unit: SIMULATED_CORPORATE_TREASURY, outcome: full.outcome, lossType: truth.lossType,
    requestedPaymentUsd, legitimateObligationUsd: legitimateObligation, financialExposureUsd,
    estimatedPreventableLossUsd: preventableExcess, deterministicDetected, aiIncrementalDetected,
    reviewCostUsd: dollars(full.reviewCost), inferenceCostUsd: dollars(full.inferenceCost),
    blockchainFeeUsd: dollars(full.txCost), screeningCostUsd: dollars(full.screeningCost),
    falsePositiveCostUsd: dollars(full.fpCost), guardianRewardUsd: dollars(reward.rewardPool),
    estimatedNetFinancialBenefitUsd: dollars(net), advancedRulesNetBenefitUsd: dollars(advanced),
    aiIncrementalValueUsd: dollars(net - advanced),
    simulatedFinancialExposure: { unit: SIMULATED_CORPORATE_TREASURY, amountUsd: financialExposureUsd },
    estimatedPreventedLossInSimulation: { unit: SIMULATED_CORPORATE_TREASURY, amountUsd: prevented },
    verifiedStellarTestnetTransfers: [], contributionManifest,
  };
}
