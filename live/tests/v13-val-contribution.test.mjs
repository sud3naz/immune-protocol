import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  evaluateCoalitions, computeContributions, computeAutomaticReward,
  buildContributionManifest, verifyContributionManifest, aggregateContributions, canonicalJSON,
} from '../v13-val/contribution.mjs';

const loss = 90_000_000n;
const sum = values => values.reduce((a, b) => a + b, 0n);

function ballot(guardian, family = guardian, decision = 'STOP', proofs = ['proof']) {
  return { guardian, family, decision, countedInQuorum: decision !== 'ABSTAIN',
    verifiedEvidenceIds: proofs, inferenceCost: 0n, screeningFee: 0n };
}

function fixture(ballots = [ballot('G1', 'A'), ballot('G2', 'A'), ballot('G3', 'B'),
  ballot('G4', 'C', 'ABSTAIN', []), ballot('G5', 'D', 'ABSTAIN', [])], amount = loss) {
  return {
    unit: 'stroops', ballots,
    order: { id: 'invoice-42', vault: 'vault-1', advancedBaselineBlocked: false,
      policyBlocked: false, adjudicatedFraud: true, verifiedLoss: amount,
      evidenceComponents: [{ id: 'duplicate', loss: amount, sufficientEvidenceSets: [['proof']] }],
      quorum: 2, requireDiversity: true },
    costPolicy: { fpCost: 0n, reviewCost: 0n, txCostPerOrder: 0n, rewardCap: amount, freePool: amount },
  };
}

function legitimate(ballots) {
  const data = fixture(ballots);
  Object.assign(data.order, { adjudicatedFraud: false, verifiedLoss: 0n, evidenceComponents: [] });
  data.costPolicy.fpCost = 600n;
  return data;
}

function assertUnpaid(data) {
  const reward = computeAutomaticReward(data);
  assert.equal(reward.rewardPool, 0n);
  assert.equal(reward.roundingDust, 0n);
  assert.deepEqual(reward.onChainWeights, []);
  assert.equal(reward.weights.length, data.ballots.length);
  for (const w of reward.weights) {
    assert.equal(w.bps, 0n);
    assert.equal(w.expectedClaim, 0n);
  }
}

test('1. Indispensable proof makes G1 pivotal and removes a substitutable STOP', () => {
  const data = fixture();
  data.ballots[0].verifiedEvidenceIds.push('original');
  data.order.evidenceComponents[0].sufficientEvidenceSets = [['proof', 'original']];
  const rows = evaluateCoalitions(data);
  assert.equal(rows[6].outcome, 'AI_STOPPED');
  assert.equal(rows[6].preventedLoss, 0n);
  assert.equal(rows[5].preventedLoss, loss);
  const c = computeContributions(data);
  assert.deepEqual(c[0].uniqueDetection, { componentIds: ['duplicate'], loss });
  assert.equal(c[2].uniqueDetection.loss, 0n);
  assert.deepEqual(c.map(x => x.exactShapley.numerators.netValue), [60n * loss, 0n, 60n * loss, 0n, 0n]);
  assert.deepEqual(computeAutomaticReward(data).weights.map(w => w.bps), [5000n, 0n, 5000n, 0n, 0n]);

  const alone = fixture([ballot('G1')]);
  assert.equal(computeContributions(alone)[0].uniqueDetection.loss, loss);
  assert.equal(evaluateCoalitions(alone)[1].outcome, 'INCONCLUSIVE');
  assertUnpaid(alone);
});

test('2. Five interchangeable guardians share one loss symmetrically', () => {
  const data = fixture(['GA', 'GB', 'GC', 'GD', 'GE'].map(g => ballot(g)));
  for (const c of computeContributions(data)) {
    assert.equal(c.leaveOneOut.preventedLoss, 0n);
    assert.equal(c.exactShapley.numerators.preventedLoss, 24n * loss);
    assert.equal(c.redundancyAdjusted.numerator, 24n * loss);
    assert.equal(c.uniqueDetection.loss, 0n);
  }
  assert.deepEqual(computeAutomaticReward(data).weights.map(w => w.bps), Array(5).fill(2000n));
});

test('3. Family redundancy dilutes financial contribution even with identical evidence', () => {
  const data = fixture();
  const [a, b, diverse] = computeContributions(data);
  assert.equal(a.exactShapley.numerators.netValue, b.exactShapley.numerators.netValue);
  assert.equal(diverse.exactShapley.numerators.netValue, 4n * a.exactShapley.numerators.netValue);
  assert.equal(a.redundancyAdjusted.numerator, diverse.redundancyAdjusted.numerator);
  assert.equal(a.redundancyAdjusted.numerator, 40n * loss);
  assert.deepEqual(a.marginalFinancialValue, {
    min: 0n, max: loss, meanNumerator: 4n * loss, meanDenominator: 16n, pivotalCount: 4,
  });
});

test('4. A false STOP charges each causal guardian and pays no bounty', () => {
  const data = legitimate([ballot('GA'), ballot('GB')]);
  assert.equal(evaluateCoalitions(data)[3].fpCost, 600n);
  for (const c of computeContributions(data)) {
    assert.equal(c.exactShapley.numerators.fpCost, 600n);
    assert.deepEqual(c.fpCostAttribution, { numerator: -600n, denominator: 2n });
    assert.equal(c.exactShapley.numerators.netValue, -600n);
  }
  assertUnpaid(data);
});

test('5. Shadow and abstaining guardians have no vote, evidence credit or on-chain weight', () => {
  const data = fixture();
  data.ballots[3] = { ...ballot('G4'), countedInQuorum: false };
  data.ballots[4].verifiedEvidenceIds.push('proof');
  assert.equal(evaluateCoalitions(data)[24].outcome, 'INCONCLUSIVE');
  const reward = computeAutomaticReward(data);
  assert.deepEqual(reward.weights.slice(3).map(w => w.bps), [0n, 0n]);
  assert.deepEqual(reward.onChainWeights.map(w => w.guardian), ['G1', 'G2', 'G3']);
  for (const c of computeContributions(data).slice(3)) {
    assert.equal(c.exactShapley.numerators.netValue, 0n);
    assert.equal(c.redundancyAdjusted.numerator, 0n);
  }
});

test('6. Rare high-value detection outweighs frequent low-value detections across orders', () => {
  const orders = [1000n, 1000n, 1000n, 100_000n].map((amount, i) => {
    const data = fixture([ballot('RARE'), ballot('COMMON'), ballot('CORROBORATOR')], amount);
    data.order.id = String(i);
    data.ballots[i === 3 ? 1 : 0].verifiedEvidenceIds = [];
    data.ballots[2].verifiedEvidenceIds = [];
    if (i % 2) data.ballots.reverse();
    return data;
  });
  const portfolio = aggregateContributions(orders.map(buildContributionManifest));
  assert.deepEqual(portfolio, aggregateContributions(orders));
  const [common, support, rare] = portfolio.contributions;
  assert.equal(common.uniqueDetection.count, 3);
  assert.equal(rare.uniqueDetection.count, 1);
  assert.equal(rare.uniqueDetection.loss, 100_000n);
  assert.ok(rare.netContribution.numerator > common.netContribution.numerator);
  assert.equal(rare.expectedClaim, 3000n);
  assert.equal(common.expectedClaim, 90n);
  assert.equal(support.expectedClaim, 0n);
  assert.deepEqual(rare.rewardShare, { numerator: 3000n, denominator: 3090n });
  assert.equal(portfolio.totals.netValue, 103_000n);
});

test('7. ALLOW votes rescue legitimate payments and earn positive signed FP credit', () => {
  const data = legitimate([ballot('GA'), ballot('GB'), ...['GC', 'GD', 'GE'].map(g => ballot(g, g, 'ALLOW', []))]);
  const rows = evaluateCoalitions(data);
  assert.equal(rows[3].outcome, 'AI_STOPPED');
  assert.equal(rows[15].outcome, 'INCONCLUSIVE');
  assert.equal(rows[31].outcome, 'PAID');
  const c = computeContributions(data);
  assert.ok(c[0].fpCostAttribution.numerator < 0n);
  assert.ok(c.slice(2).every(x => x.fpCostAttribution.numerator > 0n));
  assert.equal(sum(c.map(x => x.fpCostAttribution.numerator)), 0n);
  assertUnpaid(data);
});

test('8. A costly newcomer destroys value and retains a signed negative contribution', () => {
  const data = fixture([ballot('GA'), ballot('GB'), ballot('GC')], 3000n);
  data.ballots[2].inferenceCost = 1200n;
  data.ballots[2].screeningFee = 100n;
  const newcomer = computeContributions(data)[2];
  assert.equal(newcomer.leaveOneOut.netValue, -1300n);
  assert.equal(newcomer.exactShapley.numerators.netValue, -1800n);
  const manifest = buildContributionManifest(data);
  assert.equal(manifest.contributions[2].exactShapley.numerators.netValue, '-1800');
  assert.equal(manifest.reward.weights[2].bps, '0');
  assert.equal(manifest.reward.rewardPool, '90');
  assert.equal(manifest.coalitions[7].systemValue, '1800');
  assert.equal(manifest.coalitions[7].buyerValue, '1700');
});

test('9. Baseline and policy holds take priority, with zero incremental loss and no award', () => {
  for (const gate of ['advancedBaselineBlocked', 'policyBlocked']) {
    const data = fixture();
    data.order[gate] = true;
    data.order.settleGraceExpired = true;
    data.ballots[0].inferenceCost = 17n;
    const rows = evaluateCoalitions(data);
    assert.ok(rows.every(r => r.outcome === 'POLICY_HELD' && r.preventedLoss === loss));
    assert.equal(rows[31].netValue, -17n);
    assert.equal(computeAutomaticReward(data).eligibleIncrementalLoss, 0n);
    assertUnpaid(data);
  }
});

test('10. Worked 32-mask game, exact efficiency, equal remainders and ASCII tie break', () => {
  const data = fixture();
  const rows = evaluateCoalitions(data);
  assert.equal(rows.length, 32);
  for (let mask = 0; mask < 32; mask++) {
    const winning = (mask & 4) && (mask & 3);
    assert.equal(rows[mask].mask, mask);
    assert.equal(rows[mask].netValue, winning ? loss : 0n);
  }
  const c = computeContributions(data);
  assert.deepEqual(c.map(x => x.leaveOneOut.preventedLoss), [0n, 0n, loss, 0n, 0n]);
  assert.deepEqual(c.map(x => x.exactShapley.numerators.netValue),
    [15_000_000n, 15_000_000n, 60_000_000n, 0n, 0n].map(x => x * 120n));
  checkEfficiency(rows, c, 120n);
  const reward = computeAutomaticReward(data);
  assert.equal(reward.rewardPool, 2_700_000n);
  assert.deepEqual(reward.weights.map(w => w.bps), [1667n, 1667n, 6666n, 0n, 0n]);
  assert.deepEqual(reward.weights.map(w => w.expectedClaim), [450090n, 450090n, 1799820n, 0n, 0n]);
  assert.equal(sum(reward.weights.map(w => w.bps)), 10000n);
  assert.equal(reward.roundingDust, 0n);
  data.ballots.reverse();
  assert.deepEqual(computeAutomaticReward(data).weights.map(w => w.bps), [0n, 0n, 6666n, 1667n, 1667n]);
});

function checkEfficiency(rows, contributions, denominator) {
  for (const c of contributions) assert.equal(c.exactShapley.denominator, denominator);
  for (const key of ['netValue', 'preventedLoss', 'fpCost', 'reviewCost', 'inferenceCost', 'txCost', 'screeningCost']) {
    assert.equal(sum(contributions.map(c => c.exactShapley.numerators[key])),
      denominator * (rows.at(-1)[key] - rows[0][key]), key);
  }
}

test('11. Canonical JSON round-trip and independent replay reject tampered reports, even rehashed', () => {
  const data = fixture();
  const manifest = buildContributionManifest(data);
  assert.equal(manifest.domain, 'IMMUNE13_CONTRIBUTION_V1');
  assert.equal(manifest.input.costPolicy.requireNetBuyerPositive, true);
  assert.equal(manifest.input.costPolicy.rewardBps, '300');
  assert.equal(verifyContributionManifest(JSON.parse(JSON.stringify(manifest))), true);
  assert.equal(buildContributionManifest(Object.fromEntries(Object.entries(data).reverse())).contributionHash,
    manifest.contributionHash);
  for (const mutate of [
    m => { m.reward.weights[0].bps = '5000'; },
    m => { m.reward.onChainWeights[0].weight_bps++; },
    m => { m.reward.weights[0].expectedClaim = '0'; },
    m => { m.coalitions[19].netValue = '-1'; },
    m => { m.contributions[1].exactShapley.numerators.netValue = '1'; },
    m => { m.input.ballots[2].verifiedEvidenceIds = []; },
    m => { m.input.order.evidenceComponents[0].sufficientEvidenceSets = [['unknown']]; },
    m => { m.input.order.id = 'other'; },
    m => { m.input.order.vault = 'other'; },
    m => { m.contributionHash = 'invalid'; },
  ]) {
    const altered = structuredClone(manifest);
    mutate(altered);
    assert.throws(() => verifyContributionManifest(altered), /mismatch/);
  }
  const forged = structuredClone(manifest);
  delete forged.contributionHash;
  forged.reward.weights[0].bps = '1';
  forged.contributionHash = createHash('sha256').update(canonicalJSON(forged)).digest('hex');
  assert.throws(() => verifyContributionManifest(forged), /mismatch/);
  data.order.vault = 'changed';
  assert.throws(() => verifyContributionManifest(buildContributionManifest(data), manifest.contributionHash));
});

test('Four guardians replay all 16 masks with side-specific diversity and REVIEW precedence', () => {
  const data = fixture([ballot('GA', 'A'), ballot('GB', 'A'),
    ballot('GC', 'C', 'REVIEW', []), ballot('GD', 'D', 'ALLOW', [])]);
  Object.assign(data.costPolicy, { txCostPerOrder: 13n, reviewCost: 71n });
  data.ballots[1].screeningFee = 3n;
  data.ballots[2].inferenceCost = 5n;
  const rows = evaluateCoalitions(data);
  assert.equal(rows.length, 16);
  assert.equal(rows[0].outcome, 'PAID');
  assert.equal(rows[0].txCost, 0n);
  assert.equal(rows[1].outcome, 'INCONCLUSIVE');
  assert.equal(rows[3].outcome, 'NEEDS_REVIEW');
  assert.equal(rows[5].outcome, 'NEEDS_REVIEW');
  assert.equal(rows[15].outcome, 'NEEDS_REVIEW');
  assert.equal(rows[15].preventedLoss, 0n);
  assert.equal(rows[15].systemValue, -89n);
  assert.equal(rows[15].netValue, -92n);
  checkEfficiency(rows, computeContributions(data), 24n);
  assertUnpaid(data);

  data.order.requireDiversity = false;
  assert.equal(evaluateCoalitions(data)[15].outcome, 'AI_STOPPED');
  data.order.settleGraceExpired = true;
  assert.equal(evaluateCoalitions(data)[15].outcome, 'INCONCLUSIVE');
  assertUnpaid(data);
  data.order.settleGraceExpired = false;
  data.order.requireDiversity = true;
  data.ballots = [ballot('GA', 'A', 'ALLOW', []), ballot('GB', 'A', 'ALLOW', []),
    ballot('GC', 'C', 'REVIEW', []), ballot('GD', 'D', 'REVIEW', [])];
  assert.equal(evaluateCoalitions(data)[3].outcome, 'INCONCLUSIVE');
  data.ballots[1].family = 'B';
  assert.equal(evaluateCoalitions(data)[3].outcome, 'PAID');
  assert.equal(evaluateCoalitions(data)[15].outcome, 'NEEDS_REVIEW');
});

test('Independent components, overlapping alternatives, partial coverage and irrelevant evidence', () => {
  const data = fixture([ballot('GA', 'A', 'STOP', ['a', 'b']), ballot('GB', 'B', 'STOP', ['c']),
    ballot('GC', 'C', 'STOP', ['other']), ballot('GD', 'D', 'STOP', ['b'])], 1000n);
  data.order.evidenceComponents = [
    { id: 'one', loss: 500n, sufficientEvidenceSets: [['a'], ['b', 'c']] },
    { id: 'two', loss: 300n, sufficientEvidenceSets: [['c']] },
    { id: 'three', loss: 200n, sufficientEvidenceSets: [['other', 'missing']] },
  ];
  const rows = evaluateCoalitions(data);
  assert.equal(rows[3].preventedLoss, 800n);
  assert.equal(rows[5].preventedLoss, 500n);
  assert.equal(rows[6].preventedLoss, 300n);
  assert.equal(rows[10].preventedLoss, 800n);
  assert.equal(rows[15].preventedLoss, 800n);
  const c = computeContributions(data);
  assert.equal(c[1].uniqueDetection.loss, 300n);
  assert.equal(c[0].uniqueDetection.loss, 0n);
  assert.deepEqual(c.map(x => x.redundancyAdjusted.numerator), [4000n, 11200n, 0n, 4000n]);
  assert.ok(c[2].exactShapley.numerators.preventedLoss > 0n);
  const reward = computeAutomaticReward(data);
  assert.equal(reward.weights[2].bps, 0n);
  assert.equal(reward.rewardPool, 24n);
  checkEfficiency(rows, c, 24n);
});

test('Unfunded, uneconomic, zero-score and below-one-unit awards skip assessment', () => {
  const data = fixture([ballot('GA'), ballot('GB')], 1000n);
  data.costPolicy.freePool = 0n;
  assertUnpaid(data);
  data.costPolicy.freePool = 1000n;
  data.costPolicy.txCostPerOrder = 970n;
  assertUnpaid(data);
  data.costPolicy.requireNetBuyerPositive = false;
  assert.equal(computeAutomaticReward(data).rewardPool, 30n);
  data.costPolicy.txCostPerOrder = 1000n;
  assertUnpaid(data);
  data.costPolicy.txCostPerOrder = 0n;
  data.ballots[0].inferenceCost = 600n;
  data.ballots[1].verifiedEvidenceIds = [];
  assert.equal(evaluateCoalitions(data)[3].netValue, 400n);
  assert.equal(computeAutomaticReward(data).totalScore, 0n);
  assertUnpaid(data);
  assertUnpaid(fixture([ballot('GA'), ballot('GB')], 33n));
  data.ballots[0].verifiedEvidenceIds = [];
  assert.equal(evaluateCoalitions(data)[3].outcome, 'AI_STOPPED');
  assertUnpaid(data);
});

test('Huge loss, cap, free pool, exact claim floors and unallocated dust', () => {
  const huge = (1n << 120n) + 987654321n;
  const data = fixture([ballot('GA'), ballot('GB')], huge);
  data.order.verifiedLoss = String(huge);
  let reward = computeAutomaticReward(data);
  assert.equal(reward.rewardPool, huge * 300n / 10000n);
  assert.equal(reward.weights[0].expectedClaim, reward.rewardPool / 2n);
  data.costPolicy.rewardCap = 101n;
  assert.equal(computeAutomaticReward(data).rewardPool, 101n);
  data.costPolicy.freePool = 77n;
  reward = computeAutomaticReward(data);
  assert.equal(reward.rewardPool, 77n);
  assert.deepEqual(reward.weights.map(w => w.expectedClaim), [38n, 38n]);
  assert.equal(reward.roundingDust, 1n);
  assert.equal(verifyContributionManifest(buildContributionManifest(data)), true);
});

test('Mixed roster sizes preserve exact portfolio charges, LOO, income and Shapley efficiency', () => {
  const pair = legitimate([ballot('G3'), ballot('G1')]);
  pair.ballots[1].inferenceCost = 7n;
  const five = fixture();
  const { totals, contributions } = aggregateContributions([pair, buildContributionManifest(five)]);
  assert.equal(totals.inferenceCost, 7n);
  assert.equal(totals.netValue, loss - 607n);
  assert.equal(contributions[0].inferenceCost, 7n);
  assert.equal(contributions[0].leaveOneOut.netValue, -607n);
  assert.equal(contributions[2].leaveOneOut.preventedLoss, loss);
  assert.deepEqual(contributions[0].fpCostAttribution, { numerator: -36000n, denominator: 120n });
  assert.equal(sum(contributions.map(c => c.netContribution.numerator)), 120n * totals.netValue);
  assert.equal(sum(contributions.map(c => c.expectedClaim)), totals.rewardPool - totals.roundingDust);
  pair.unit = 'micro_usd';
  assert.throws(() => aggregateContributions([pair, five]), /Mixed monetary units/);
});

test('Invalid snapshots fail before payout and input objects remain unchanged', () => {
  const original = fixture();
  const copy = structuredClone(original);
  buildContributionManifest(original);
  assert.deepEqual(original, copy);
  for (const bad of [1.2, NaN, Infinity, undefined, null, -1, '2.5', '1e3', Number.MAX_SAFE_INTEGER + 1]) {
    const data = fixture();
    data.costPolicy.freePool = bad;
    assert.throws(() => computeAutomaticReward(data));
  }
  for (const mutate of [
    d => { d.ballots = []; },
    d => { d.ballots.push(ballot('G6')); },
    d => { d.ballots[1].guardian = 'G1'; },
    d => { d.ballots[1].countedInQuorum = 'false'; },
    d => { d.order.evidenceComponents[0].sufficientEvidenceSets = [[]]; },
    d => { d.order.evidenceComponents.push({ ...d.order.evidenceComponents[0], loss: 0n }); },
    d => { d.order.verifiedLoss--; },
    d => { d.order.adjudicatedFraud = 'true'; },
    d => { d.order.quorum = 0; },
    d => { d.costPolicy.unit = 'micro_usd'; },
    d => { d.metadata = { unexpected: undefined }; },
  ]) {
    const data = fixture();
    mutate(data);
    assert.throws(() => buildContributionManifest(data));
  }
  assert.equal(canonicalJSON({ z: 10n, a: { '2': 1, '10': -3n } }), '{"a":{"10":"-3","2":1},"z":"10"}');
});

test('Independent arrival-order enumeration reproduces every signed five-player numerator', () => {
  const ballots = [ballot('GA'), ballot('GB'), ballot('GC', 'GA', 'STOP', []),
    ballot('GD', 'GD', 'ALLOW', []), ballot('GE', 'GE', 'ALLOW', [])];
  ballots[0].inferenceCost = 43n;
  ballots[2].screeningFee = 7n;
  const games = ['netValue', 'preventedLoss', 'fpCost', 'reviewCost', 'inferenceCost', 'txCost', 'screeningCost'];
  for (const data of [fixture(ballots), legitimate(ballots)]) {
    Object.assign(data.costPolicy, { reviewCost: 23n, txCostPerOrder: 101n });
    const rows = evaluateCoalitions(data);
    const totals = ballots.map(() => Object.fromEntries(games.map(key => [key, 0n])));
    let permutations = 0;
    function enumerate(mask, path) {
      if (path.length === ballots.length) {
        permutations++;
        let before = rows[0];
        for (const i of path) {
          const after = rows[before.mask | (1 << i)];
          for (const key of games) totals[i][key] += after[key] - before[key];
          before = after;
        }
        return;
      }
      for (let i = 0; i < ballots.length; i++) {
        if (!(mask & (1 << i))) enumerate(mask | (1 << i), [...path, i]);
      }
    }
    enumerate(0, []);
    assert.equal(permutations, 120);
    assert.deepEqual(computeContributions(data).map(c => c.exactShapley.numerators), totals);
  }
});
