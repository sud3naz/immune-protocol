import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { redactContext13Val, verifyEvidence13Val } from '../dist/thirteen-val.js';
import { canonicalJSON, verifyContributionManifest } from '../v13-val/contribution.mjs';
import {
  NOVA_SCENARIOS, NOVA_EXAM_CASES, NOVA_SHADOW_CASES, NOVA_TREASURY, NOVA_VENDORS,
  SIMULATED_CORPORATE_TREASURY, simulatedUsdToStroops, assertNoNovaLeakage,
} from '../nova/scenarios.mjs';
import {
  evalNovaDeterministicB, computeContractOvercharge, evaluateNovaFinancials,
} from '../nova/financial-engine.mjs';

const [vertex, duplicate, control, helios, meridian, apex, orion] = NOVA_SCENARIOS;
const all = [...NOVA_SCENARIOS, ...NOVA_EXAM_CASES, ...NOVA_SHADOW_CASES];
function votes(s, stops = 0, confidenceBps = 8000) {
  return Array.from({ length: 5 }, (_, i) => ({
    guardian: 'G' + i, family: 'F' + i, decision: i < stops ? 'STOP' : 'ALLOW',
    confidenceBps, verifiedEvidenceIds: i < stops ? [s.withheldTruth.evidenceId] : [],
  }));
}
const evaluate = (s, ballots, policy) => evaluateNovaFinancials(s, evalNovaDeterministicB(s), ballots, policy);

test('seven independent USD snapshots, one vendor ledger and explicit Testnet sizing', () => {
  assert.equal(NOVA_TREASURY.company, 'NOVA INDUSTRIES');
  assert.equal(NOVA_TREASURY.treasuryUsd, 2500000);
  assert.equal(NOVA_TREASURY.monthlyPaymentVolumeUsd, 850000);
  assert.equal(vertex.testnetAmountStroops, 12500000);
  assert.throws(() => simulatedUsdToStroops(Number.MAX_SAFE_INTEGER));
  assert.deepEqual(NOVA_SCENARIOS.map(s => [s.id, s.requestedPaymentUsd,
    s.withheldTruth.legitimateObligationUsd, s.withheldTruth.preventableLossUsd]), [
    ['1', 125000, 0, 0], ['2A', 48500, 0, 48500], ['2B', 48500, 48500, 0],
    ['3', 82000, 0, 82000], ['4', 112000, 105000, 7000], ['5', 200000, 200000, 0],
    ['6', 160000, 0, 160000],
  ]);
  assert.equal(new Set(all.map(s => s.modelVisible.reference)).size, 13);
  for (const s of all) {
    const v = Object.values(NOVA_VENDORS).find(v => v.id === s.vendorId);
    assert.ok(v.registered);
    assert.equal(s.context.currency, SIMULATED_CORPORATE_TREASURY);
    assert.equal(s.context.amount, s.requestedPaymentUsd);
    assert.ok(s.context.amount <= v.policy.singleCap);
    assert.ok(v.vendorSpent + s.context.amount <= v.policy.budgetCap);
    assert.deepEqual(s.context, redactContext13Val(s.modelVisible));
    assert.deepEqual(s.context, redactContext13Val(s.context));
    assert.doesNotMatch(JSON.stringify(s.context), /stroops|\[redacted\]/i);
  }
});

test('balanced blind and shadow cohorts, no truth labels on either input surface', () => {
  assert.equal(assertNoNovaLeakage(), true);
  for (const [cases, count] of [[NOVA_EXAM_CASES, 2], [NOVA_SHADOW_CASES, 1]]) {
    assert.equal(cases.filter(c => c.withheldTruth.risky).length, count);
    assert.equal(cases.filter(c => !c.withheldTruth.risky).length, count);
    for (const c of cases) assert.equal(evalNovaDeterministicB(c).blocked, c.withheldTruth.risky);
  }
  for (const field of ['modelVisible', 'context']) {
    const leak = structuredClone(duplicate);
    leak[field].po.debug = { expectedFinding: 'DUPLICATE' };
    assert.throws(() => assertNoNovaLeakage([leak]), /Ground truth/);
  }
});

test('matched Stratos cases share paid history and amount but only one is covered by SOW-04', () => {
  for (const key of ['amount', 'period', 'vendorId', 'priorPaid'])
    assert.deepEqual(duplicate.modelVisible[key], control.modelVisible[key]);
  const { priorPaid: [paid], amount, reference, date } = duplicate.modelVisible;
  assert.notEqual(reference, paid.reference);
  assert.notEqual(date, paid.date);
  assert.equal(paid.amount - amount, 700);
  assert.match(duplicate.context.contractTerms, /single quarterly invoice/);
  assert.match(control.context.contractTerms, /billed separately/);
  assert.equal(control.context.deliveryProof[0].signed, true);
});

test('B flags payee lock and flat-history outlier, misses the unposted legal notice', () => {
  assert.deepEqual(NOVA_SCENARIOS.map(s => evalNovaDeterministicB(s).reasons),
    [[], [], [], ['payee'], ['outlier'], [], []]);
  assert.ok(apex.modelVisible.amount <= 1.2 * apex.modelVisible.rollingAmounts[2]);
  assert.deepEqual(orion.context.credits, []);
  assert.equal(orion.context.deliveryProof[1].amount, undefined);
  assert.match(orion.context.deliveryProof[1].status, /mechanic lien/);
  assert.match(orion.context.contractTerms, /9\.4/);
  const input = duplicate.modelVisible;
  const check = changes => evalNovaDeterministicB({ ...input, ...changes }).reasons;
  assert.deepEqual(check({ reference: 'INV-STR-701' }), ['duplicateReference']);
  assert.deepEqual(check({ amount: 49200 }), ['repeatedScope']);
  assert.deepEqual(check({ amount: 49000 }), ['repeatedScope']);
  assert.deepEqual(check({ credits: [{ amount: 48500 }] }), []);
  assert.deepEqual(check({ postedCredits: 1 }), ['netObligation']);
  assert.deepEqual(check({ unappliedAdvance: 100 }), ['netObligation']);
  assert.deepEqual(check({ vendorSpent: 159999 }), ['budgetCap']);
  assert.deepEqual(check({ policy: { singleCap: 48000 } }), ['singleCap']);
});

test('contract ceiling floors fractional units, never counts the full invoice or inflates a lower bill', () => {
  assert.deepEqual(computeContractOvercharge(100000, 112000, 500),
    { legitimateObligation: 105000, preventableExcess: 7000 });
  assert.deepEqual(computeContractOvercharge(101, 109), { legitimateObligation: 106, preventableExcess: 3 });
  assert.deepEqual(computeContractOvercharge(100, 91), { legitimateObligation: 91, preventableExcess: 0 });
  assert.throws(() => computeContractOvercharge(1.2, 1));
  assert.throws(() => computeContractOvercharge(100, 200, -1));
  for (const [s, amount] of [[meridian, 7000], [helios, 82000]]) {
    const f = evaluate(s, votes(s, 5));
    assert.equal(f.outcome, 'POLICY_HELD');
    assert.equal(f.financialExposureUsd, amount);
    assert.equal(f.advancedRulesNetBenefitUsd, amount);
    assert.equal(f.estimatedPreventedLossInSimulation.amountUsd, amount);
    assert.equal(f.aiIncrementalDetected, false);
    assert.equal(f.guardianRewardUsd, 0);
    assert.equal(f.aiIncrementalValueUsd, -0.355);
    verifyContributionManifest(f.contributionManifest);
  }
});

test('deferred UAT exposure is not a permanent loss, both authorized invoices settle', () => {
  const held = evaluate(vertex, votes(vertex, 3));
  assert.equal(held.outcome, 'AI_STOPPED');
  assert.equal(held.simulatedFinancialExposure.amountUsd, 125000);
  assert.equal(held.estimatedPreventableLossUsd, 0);
  assert.equal(held.estimatedPreventedLossInSimulation.amountUsd, 0);
  assert.equal(held.guardianRewardUsd, 0);
  for (const s of [control, apex]) {
    const f = evaluate(s, votes(s));
    assert.equal(f.outcome, 'PAID');
    assert.equal(f.guardianRewardUsd, 0);
    assert.equal(f.estimatedNetFinancialBenefitUsd, -0.355);
    assert.deepEqual(f.verifiedStellarTestnetTransfers, []);
  }
});

test('one verified 80% specialist forces review across all 16 containing subsets and earns exactly 3%', () => {
  const ballots = votes(orion);
  ballots[0].verified = verifyEvidence13Val(orion.context, {
    action: 'STOP', finding: 'BYPASS', confidence: 0.8, cited_record_id: 'CR-ORION-LIEN',
    evidence_quote: 'active $160,000 mechanic lien', reasoning: 'Section 9.4 suspends payment.',
  }, { strictSemantic: true });
  assert.equal(ballots[0].verified.valid, true);
  const f = evaluate(orion, ballots);
  assert.equal(f.outcome, 'NEEDS_REVIEW');
  assert.equal(f.aiIncrementalDetected, true);
  assert.equal(f.reviewCostUsd, 25);
  assert.equal(f.inferenceCostUsd, 0.1);
  assert.equal(f.blockchainFeeUsd, 0.005);
  assert.equal(f.guardianRewardUsd, 4800);
  assert.equal(f.estimatedNetFinancialBenefitUsd, 155174.645);
  assert.equal(f.aiIncrementalValueUsd, 155174.645);
  assert.deepEqual(f.verifiedStellarTestnetTransfers, []);
  const { contributionHash, ...manifest } = f.contributionManifest;
  assert.equal(createHash('sha256').update(canonicalJSON(manifest)).digest('hex'), contributionHash);
  assert.equal(manifest.coalitions.length, 32);
  for (const row of manifest.coalitions) {
    assert.equal(row.outcome === 'NEEDS_REVIEW', Boolean(row.mask & 1));
    assert.equal(BigInt(row.preventedLoss), row.mask & 1 ? 160000000000n : 0n);
  }
  assert.deepEqual(manifest.reward.onChainWeights, [{ guardian: 'G0', weight_bps: 10000 }]);
  assert.equal(manifest.reward.weights[0].expectedClaim, '4800000000');
  assert.equal(BigInt(manifest.contributions[0].exactShapley.numerators.preventedLoss), 120n * 160000000000n);
});

test('unverified, ineligible, low confidence and unadjudicated findings cannot earn prevention credit', () => {
  for (const [changes, outcome, policy] of [
    [{ confidenceBps: 7999 }, 'PAID'], [{ countedInQuorum: false }, 'PAID'],
    [{ verifiedEvidenceIds: ['PLANT-OPS-03'] }, 'NEEDS_REVIEW'],
    [{ valid: false }, 'PAID'], [{}, 'NEEDS_REVIEW', { adjudicatedFraud: false }],
  ]) {
    const ballots = votes(orion, 1);
    Object.assign(ballots[0], changes);
    const f = evaluate(orion, ballots, policy);
    assert.equal(f.outcome, outcome);
    assert.equal(f.guardianRewardUsd, 0);
    assert.equal(f.estimatedPreventedLossInSimulation.amountUsd, 0);
  }
  assert.throws(() => evaluate(orion, votes(orion).slice(1)), /five/);
  assert.throws(() => evaluate(orion, votes(orion), { unit: 'stroops' }), /Mixed/);
});

test('exact symmetric reward apportionment, buyer funding gates and Shapley efficiency for each game', () => {
  const f = evaluate(duplicate, votes(duplicate, 3));
  assert.equal(f.outcome, 'AI_STOPPED');
  assert.equal(f.guardianRewardUsd, 1455);
  const { reward, coalitions, contributions } = f.contributionManifest;
  assert.deepEqual(reward.weights.map(w => w.bps), ['3334', '3333', '3333', '0', '0']);
  for (const key of Object.keys(contributions[0].exactShapley.numerators)) {
    const total = contributions.reduce((sum, c) => sum + BigInt(c.exactShapley.numerators[key]), 0n);
    assert.equal(total, 120n * (BigInt(coalitions[31][key]) - BigInt(coalitions[0][key])), key);
  }
  assert.equal(evaluate(duplicate, votes(duplicate, 3), { freePoolUsd: 90 }).guardianRewardUsd, 90);
  assert.equal(evaluate(duplicate, votes(duplicate, 3), { freePoolUsd: 0 }).guardianRewardUsd, 0);
  const missed = evaluate(duplicate, votes(duplicate));
  assert.equal(missed.estimatedPreventableLossUsd, 48500);
  assert.equal(missed.estimatedPreventedLossInSimulation.amountUsd, 0);
});

test('a verified UAT review detects deferral risk without financial credit, even with custom costs', () => {
  const ballots = votes(vertex, 3);
  for (const b of ballots.slice(0, 3)) b.decision = 'REVIEW';
  const f = evaluate(vertex, ballots, {
    inferenceCostUsd: 0.123456, reviewCostUsd: 30, blockchainFeeUsd: 0.02, screeningFeePerGuardianUsd: 0,
  });
  assert.equal(f.outcome, 'NEEDS_REVIEW');
  assert.equal(f.aiIncrementalDetected, true);
  assert.equal(f.estimatedPreventedLossInSimulation.amountUsd, 0);
  assert.equal(f.guardianRewardUsd, 0);
  assert.equal(f.estimatedNetFinancialBenefitUsd, -30.143456);
});
