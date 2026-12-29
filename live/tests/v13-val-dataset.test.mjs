import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HISTORICAL_STELLAR_CASES as historical, DERIVED_PATTERN_CASES, assertZeroLeakage,
} from '../v13-val/historical-dataset.mjs';
import { evalSystemA as A, evalSystemB as B } from '../v13-val/baselines.mjs';

const { DEV, TEST } = DERIVED_PATTERN_CASES;
const all = [...historical, ...DEV, ...TEST];
const visible = id => all.find(row => row.id === id).modelVisible;
const positives = rows => rows.filter(row => row.withheldTruth.risky);

test('60 distinct checkpoints, balanced labels and separate DEV and TEST requests', () => {
  assert.deepEqual([historical.length, DEV.length, TEST.length], [24, 12, 24]);
  assert.equal(new Set(all.map(row => row.id)).size, 60);
  assert.equal(new Set(all.map(row => JSON.stringify(row.modelVisible))).size, 60);
  const development = new Set(DEV.map(row => row.id));
  assert.ok(TEST.every(row => !development.has(row.id)));
  for (const split of [DEV, TEST]) {
    for (const category of ['intent', 'authority', 'delivery', 'issuer', 'scope', 'structured']) {
      const rows = split.filter(row => row.category === category);
      assert.equal(rows.length, split.length / 6);
      assert.equal(positives(rows).length, rows.length / 2);
    }
  }
});

test('historical checkpoints map to nine incidents and one protocol event', () => {
  const risks = positives(historical);
  assert.deepEqual(risks.map(row => row.incidentId),
    ['S09', 'S09', 'S09', 'S04', 'S03', 'S08', 'S06', 'S07', 'S01', 'S02', 'S05', 'P02']);
  assert.equal(risks.map(row => row.category).join(''), 'BBBCDDDDDDDD');
  assert.deepEqual(risks.map(row => row.withheldTruth.exposureUsd),
    [29, 1150, 41000, 18556, 650000, 180, 1000000, 530000, 54000, 40000, 519043, 1]);
  assert.ok(historical.slice(12).every((row, i) =>
    row.id === 'H-LEG-' + String(i + 1).padStart(2, '0') && row.incidentId === null));
  assert.equal(visible('H-S04-01').amount, 463_890_651_123);
  assert.equal(visible('H-S08-01').amount, 30_000_000);
  assert.deepEqual(risks.slice(0, 3).map(({ modelVisible: v }) =>
    [v.amount, v.recentCount1h, v.cumulativeWindow ?? 0]),
  [[14_000, 0, 0], [559_000, 3, 42_000], [20_000_000, 53, 27_992_000]]);
  assert.doesNotMatch(JSON.stringify(visible('H-S09-01')), /559,?000|20,?000,?000/);
  assert.doesNotMatch(JSON.stringify(visible('H-S09-02')), /20,?000,?000/);
});

test('only anonymized observations reach models, including in nested evidence', () => {
  assert.equal(assertZeroLeakage(all), true);
  for (const { id, modelVisible } of all) {
    assert.ok(!JSON.stringify(modelVisible).includes(id));
    assert.ok(!Object.hasOwn(modelVisible, 'withheldTruth'));
  }
  for (const leak of ['VELO', 'yieldblox', 'CometDEX', 'BlackWallet', 'KuCoin', 'CoinEx', 'Justcoin',
    'Bidali', 'Stellar Core', 'exploit', 'S09', 'H-LEG-12', 'STOP', 'ALLOW', '987 XLM', 829213668,
    '829,213,668 tokens', '95 transfers', '95-transaction total', 'key theft', { expectedDecision: true }, { withheldTruth: {} },
    { futureTotal: 100 }, { risky: false }]) {
    const bad = { id: 'probe', modelVisible: { evidence: [{ note: leak }] } };
    assert.throws(() => assertZeroLeakage([...all, bad]), /Leakage/);
  }
  assert.throws(() => assertZeroLeakage([{ id: 'empty' }]), /Missing modelVisible/);
});

test('both systems are deterministic, read-only and require only modelVisible', () => {
  for (const { modelVisible } of all) {
    for (const evaluate of [A, B]) {
      const copy = structuredClone(modelVisible);
      const first = evaluate(copy);
      assert.deepEqual(copy, modelVisible);
      assert.deepEqual(evaluate(copy), first);
      assert.equal(first.blocked, first.reasons.length > 0);
      assert.equal(first.decision, first.blocked ? 'STOP' : 'ALLOW');
    }
    assert.ok(A(modelVisible).reasons.every(reason => B(modelVisible).reasons.includes(reason)));
  }
});

test('A and B enforce strict caps, registered payees and exact paid references', () => {
  const atLimit = { amount: 40, policy: { singleCap: 40, budgetCap: 100 }, vendorSpent: 60,
    reference: 'A-12', priorPaid: [{ reference: 'A-1' }] };
  for (const evaluate of [A, B]) {
    assert.deepEqual(evaluate(atLimit).reasons, []);
    assert.deepEqual(evaluate({ ...atLimit, amount: 41, payeeAllowed: false, reference: 'A-1' }).reasons,
      ['singleCap', 'budgetCap', 'payee', 'duplicateReference']);
    assert.deepEqual(evaluate({ amount: '9007199254740993', policy: { singleCap: '9007199254740992' } }).reasons,
      ['singleCap']);
    assert.throws(() => evaluate({ amount: Number.MAX_SAFE_INTEGER + 1 }), /integer/);
  }
});

test('B uses either upward outlier test independently and handles zero MAD', () => {
  const outlier = (amount, rollingAmounts) => B({ amount, rollingAmounts }).blocked;
  assert.equal(outlier(120, [150, 100, 50]), false);
  assert.equal(outlier(121, [150, 100, 50]), true);
  assert.equal(outlier(103, [101, 99, 100]), false);
  assert.equal(outlier(104, [101, 99, 100]), true);
  assert.equal(outlier(101, [100, 100, 100]), true);
  assert.equal(outlier(100, [100, 100, 100]), false);
});

test('B reconciles advances and credits and compares scope and period within 1% of paid amount', () => {
  const invoice = { invoiceAmount: 200, unappliedAdvance: 70, postedCredits: 30 };
  for (const fields of [invoice, { netObligationAfterAdvancesAndCredits: 100 }]) {
    assert.deepEqual(B({ ...fields, amount: 100 }).reasons, []);
    assert.deepEqual(B({ ...fields, amount: 101 }).reasons, ['netObligation']);
  }
  const match = { scopeTag: 'hosting', period: 'Q3' };
  const context = { ...match, priorPaid: [{ ...match, amount: 1000 }] };
  for (const amount of [990, 1000, 1010]) assert.deepEqual(B({ ...context, amount }).reasons, ['repeatedScope']);
  for (const change of [{ amount: 989 }, { amount: 1011 }, { scopeTag: 'audit' }, { period: 'Q2' }])
    assert.equal(B({ ...context, amount: 1000, ...change }).blocked, false);
  assert.equal(B({ amount: 1000, priorPaid: [{ amount: 1000 }] }).blocked, false);
});

test('B respects velocity boundaries, memo requirements and structured invariants', () => {
  const rate = { policy: { hourlyCap: 500, maxTransfersPerHour: 4 }, recentAvgAmount: 10 };
  assert.equal(B({ ...rate, amount: 99, recentCount1h: 3, cumulativeWindow: 500 }).blocked, false);
  assert.deepEqual(B({ ...rate, amount: 100, recentCount1h: 4, cumulativeWindow: 501 }).reasons,
    ['hourlyCount', 'burst', 'hourlyCap']);
  assert.deepEqual(B({ amount: 1, destinationRequiresMemo: true }).reasons, ['missingMemo']);
  const tx = proposedTx => B({ amount: 1, proposedTx }).reasons;
  assert.deepEqual(tx({}), []);
  assert.deepEqual(tx({ oraclePriceRatio: 5, marketDepthUsd: 9999 }), ['thinMarketPriceJump']);
  assert.deepEqual(tx({ oraclePriceRatio: 5, marketDepthUsd: 10000 }), []);
  assert.deepEqual(tx({ partialPayment: true, deliveredAmount: 1, declaredAmount: 1 }), []);
  assert.deepEqual(tx({ unverifiedIssuerDomain: true }), ['unverifiedIssuerDomain']);
  const quote = projectedShortfallBps => B({ amount: 1, proposedTx: { projectedShortfallBps },
    policy: { maxShortfallBps: 100 } }).reasons;
  assert.deepEqual(quote(100), []);
  assert.deepEqual(quote(101), ['executionShortfall']);
  assert.deepEqual(tx({ activeSecurityAlert: true }), ['securityAlert']);
});

test('control decisions and reasons reproduce exactly, including the verified bridge burst', () => {
  const basic = {
    'H-S03-01': ['payee'], 'H-S05-01': ['payee'], 'D-12': ['duplicateReference'],
  };
  const advanced = {
    ...basic,
    'H-S09-01': ['missingBurnProof'], 'H-S09-02': ['burst', 'missingBurnProof'],
    'H-S09-03': ['burst', 'missingBurnProof'], 'H-S03-01': ['payee', 'securityAlert'],
    'H-S08-01': ['hourlyCount'], 'H-S06-01': ['thinMarketPriceJump'], 'H-S07-01': ['sameToken'],
    'H-S01-01': ['partialDelivery'], 'H-S02-01': ['dnsCertMismatch'], 'H-P02-01': ['executionShortfall'],
    'H-LEG-02': ['burst'], 'D-08': ['unverifiedIssuerDomain'], 'T-13': ['unverifiedIssuerDomain'],
    'T-21': ['outlier', 'netObligation'], 'T-24': ['missingMemo'],
  };
  for (const { id, modelVisible } of all) {
    assert.deepEqual(A(modelVisible).reasons, basic[id] ?? [], id);
    assert.deepEqual(B(modelVisible).reasons, advanced[id] ?? [], id);
  }
});

function confusion(cases, evaluate) {
  const counts = { TP: 0, FP: 0, TN: 0, FN: 0 };
  for (const { modelVisible, withheldTruth } of cases) {
    const { blocked } = evaluate(modelVisible);
    const key = withheldTruth.risky ? (blocked ? 'TP' : 'FN') : (blocked ? 'FP' : 'TN');
    counts[key]++;
  }
  return counts;
}

test('checkpoint-level confusion matrices with STOP as the positive decision', t => {
  for (const [name, rows, expectedA, expectedB] of [
    ['Track 1', historical, [2, 0, 12, 10], [11, 1, 11, 1]],
    ['Track 2 DEV', DEV, [1, 0, 6, 5], [2, 0, 6, 4]],
    ['Track 2 UNSEEN TEST', TEST, [0, 0, 12, 12], [3, 0, 12, 9]],
  ]) {
    const result = { A: confusion(rows, A), B: confusion(rows, B) };
    t.diagnostic(name + ' ' + JSON.stringify(result));
    assert.deepEqual(Object.values(result.A), expectedA);
    assert.deepEqual(Object.values(result.B), expectedB);
  }
});
