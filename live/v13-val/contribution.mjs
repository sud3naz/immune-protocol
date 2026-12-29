// Pure replay. Ballot i owns bit i. All entry points take the same snapshot:
// { unit, order, ballots: [{ guardian, ... }], costPolicy }. Keep order ID,
// vault, loss ID and other audit metadata in the snapshot to commit them too.
// Monetary inputs are unsigned decimal strings, BigInts or safe integers.
// Reports use BigInt internally and decimal strings in the JSON manifest.
import { createHash } from 'node:crypto';

const DOMAIN = 'IMMUNE13_CONTRIBUTION_V1';
const FACT = [1n, 1n, 2n, 6n, 24n, 120n];
const BPS = 10_000n;
const costs = ['fpCost', 'reviewCost', 'inferenceCost', 'txCost', 'screeningCost'];
const games = ['netValue', 'preventedLoss', ...costs];
const sum = values => values.reduce((a, b) => a + b, 0n);
const fields = (names, fn) => Object.fromEntries(names.map(name => [name, fn(name)]));
const ascii = (a, b) => a < b ? -1 : a > b ? 1 : 0;

function check(ok, message) {
  if (!ok) throw new Error(message);
}

// Write keys directly so even integer-like keys follow lexical ordering.
// Reject values JSON.stringify would silently drop or turn into null.
export function canonicalJSON(value) {
  if (typeof value === 'bigint') return JSON.stringify(value.toString());
  if (value === null || ['string', 'boolean'].includes(typeof value)) return JSON.stringify(value);
  if (Number.isSafeInteger(value)) return String(value);
  check(typeof value === 'object', 'Expected JSON data with safe integers');
  if (Array.isArray(value)) {
    check(Reflect.ownKeys(value).length === value.length + 1 &&
      Object.keys(value).length === value.length, 'Invalid JSON array');
    return '[' + Array.from(value, canonicalJSON).join(',') + ']';
  }
  check([Object.prototype, null].includes(Object.getPrototypeOf(value)), 'Expected plain JSON object');
  const keys = Object.keys(value).sort();
  check(keys.length === Reflect.ownKeys(value).length, 'Non-JSON key');
  return '{' + keys.map(k => JSON.stringify(k) + ':' + canonicalJSON(value[k])).join(',') + '}';
}

function amount(value) {
  check((typeof value === 'bigint' && value >= 0n) ||
    (Number.isSafeInteger(value) && value >= 0) ||
    (typeof value === 'string' && /^(0|[1-9][0-9]*)$/.test(value)), 'Expected unsigned integer amount');
  return BigInt(value);
}

function id(value) {
  check(typeof value === 'string' && value.trim().length > 0, 'Missing identifier');
  return value;
}

function ids(values) {
  check(Array.isArray(values) && new Set(values).size === values.length, 'Expected distinct IDs');
  return values.map(id);
}

function snapshot(input) {
  // Clone before normalizing and validate even unused fields in archived data.
  const data = JSON.parse(canonicalJSON(input));
  const { order, ballots, costPolicy: policy } = data;
  check(Array.isArray(ballots) && ballots.length >= 1 && ballots.length <= 5, 'Expected 1..5 ballots');
  check(data.n === undefined || data.n === ballots.length, 'Roster size mismatch');
  data.n = ballots.length;
  data.unit = id(data.unit ?? order.unit ?? policy.unit);
  for (const source of [order, policy, ...ballots]) {
    check(source.unit === undefined || source.unit === data.unit, 'Mixed monetary units');
  }
  if (order.quorum === undefined) order.quorum = order.minQuorum;
  check(Number.isSafeInteger(order.quorum) && order.quorum >= 1 &&
    (order.minQuorum === undefined || order.minQuorum === order.quorum), 'Invalid quorum');
  if (order.settleGraceExpired === undefined) order.settleGraceExpired = false;
  if (policy.requireNetBuyerPositive === undefined) policy.requireNetBuyerPositive = true;
  for (const flag of [order.advancedBaselineBlocked, order.policyBlocked, order.adjudicatedFraud,
    order.requireDiversity, order.settleGraceExpired, policy.requireNetBuyerPositive]) {
    check(typeof flag === 'boolean', 'Expected boolean policy or adjudication');
  }
  for (const key of ['fpCost', 'reviewCost', 'txCostPerOrder', 'rewardCap', 'freePool']) {
    policy[key] = amount(policy[key]);
  }
  policy.rewardBps = amount(policy.rewardBps === undefined ? 300 : policy.rewardBps);
  check(policy.rewardBps >= 1n && policy.rewardBps <= 1000n, 'Invalid contract rewardBps');
  order.verifiedLoss = amount(order.verifiedLoss);
  const components = order.evidenceComponents;
  check(Array.isArray(components), 'Expected evidenceComponents');
  for (const c of components) {
    c.id = id(c.id ?? c.componentId);
    c.loss = amount(c.loss ?? c.amount);
    check(c.componentId === undefined || c.id === c.componentId, 'Conflicting component IDs');
    check(c.amount === undefined || c.loss === amount(c.amount), 'Conflicting component amounts');
    check(c.unit === undefined || c.unit === data.unit, 'Mixed component units');
    check(Array.isArray(c.sufficientEvidenceSets) && c.sufficientEvidenceSets.length > 0 &&
      c.sufficientEvidenceSets.every(set => ids(set).length > 0), 'Missing evidence requirements');
  }
  ids(components.map(c => c.id));
  check(sum(components.map(c => c.loss)) <= order.verifiedLoss, 'Components exceed verified loss');

  ballots.forEach((b, i) => {
    b.guardian = id(b.guardian ?? b.address ?? data.guardians?.[i]);
    check(b.address === undefined || b.guardian === b.address, 'Conflicting guardian addresses');
    check(/^[!-~]+$/.test(b.guardian), 'Expected ASCII guardian address');
    id(b.family);
    check(['STOP', 'ALLOW', 'REVIEW', 'ABSTAIN'].includes(b.decision), 'Invalid decision');
    check(typeof b.countedInQuorum === 'boolean', 'Missing quorum status');
    ids(b.verifiedEvidenceIds);
    b.inferenceCost = amount(b.inferenceCost);
    b.screeningFee = amount(b.screeningFee);
  });
  const roster = ids(ballots.map(b => b.guardian));
  if (data.guardians !== undefined) {
    check(canonicalJSON(data.guardians) === canonicalJSON(roster), 'Roster mismatch');
  }
  return data;
}

// Mirrors GuardiansV13Val::settle. Diversity is per side. REVIEW does
// not need diversity, and can take precedence over a qualifying ALLOW.
function settle(order, mask, counted) {
  if (order.policyBlocked || order.advancedBaselineBlocked) return 'POLICY_HELD';
  if (!mask) return 'PAID';
  if (order.settleGraceExpired) return 'INCONCLUSIVE';
  const votes = decision => counted.filter(b => b.decision === decision);
  const stop = votes('STOP'), allow = votes('ALLOW');
  const no = stop.length, yes = allow.length, review = votes('REVIEW').length;
  const diverse = side => !order.requireDiversity || new Set(side.map(b => b.family)).size >= 2;
  const q = order.quorum;
  if (no >= q && no > yes && diverse(stop)) return 'AI_STOPPED';
  if (review >= q || (no + review >= q && no + review > yes)) return 'NEEDS_REVIEW';
  if (yes >= q && yes > no && diverse(allow)) return 'PAID';
  return 'INCONCLUSIVE';
}

function replay({ order, ballots, costPolicy: policy, n }) {
  const rows = [];
  for (let mask = 0; mask < 1 << n; mask++) {
    const members = ballots.filter((_, i) => mask & (1 << i));
    const counted = members.filter(b => b.countedInQuorum && b.decision !== 'ABSTAIN');
    const outcome = settle(order, mask, counted);
    const proofs = new Set(counted.flatMap(b => b.verifiedEvidenceIds));
    const relevant = new Set();
    const covered = order.evidenceComponents.filter(c => {
      const complete = c.sufficientEvidenceSets.filter(set => set.every(proof => proofs.has(proof)));
      if (c.loss > 0n) {
        for (const set of complete) for (const proof of set) relevant.add(proof);
      }
      return complete.length > 0;
    });

    // A frozen deterministic hold prevents the reconciled loss independently
    // of ballot evidence. Review and timeout alone never establish prevention.
    const held = outcome === 'POLICY_HELD';
    const stopped = outcome === 'AI_STOPPED';
    let preventedLoss = 0n;
    if (order.adjudicatedFraud) {
      if (held) preventedLoss = order.verifiedLoss;
      if (stopped) preventedLoss = sum(covered.map(c => c.loss));
    }
    const fpCost = !order.adjudicatedFraud && (held || stopped) ? policy.fpCost : 0n;
    const reviewCost = outcome === 'NEEDS_REVIEW' ? policy.reviewCost : 0n;
    // Recorded fees and inference are separate buyer expenses. Enter only
    // incremental inference here. Screening is an internal system transfer.
    const inferenceCost = sum(members.map(b => b.inferenceCost));
    const screeningCost = sum(members.map(b => b.screeningFee));
    const txCost = mask ? policy.txCostPerOrder : 0n;
    const systemValue = preventedLoss - fpCost - reviewCost - inferenceCost - txCost;
    const buyerValue = systemValue - screeningCost;
    const netValue = mask ? buyerValue - rows[0].buyerValue : 0n;
    rows.push({ mask, outcome, coveredComponentIds: covered.map(c => c.id), relevantEvidenceIds: [...relevant],
      preventedLoss, fpCost, reviewCost, inferenceCost, txCost, screeningCost,
      systemValue, buyerValue, netValue });
  }
  return rows;
}

export function evaluateCoalitions(input) {
  return replay(snapshot(input));
}

function popcount(mask) {
  let size = 0;
  for (; mask; mask &= mask - 1) size++;
  return size;
}

// Evidence diagnostics ignore quorum and intervention. A component is unique
// to i if no sufficient proof survives removal of i. Split its value once
// among the union of inclusion-minimal provider sets for redundancy reporting.
function evidenceDiagnostics({ order, n }, rows) {
  const results = Array.from({ length: n }, () => ({
    uniqueDetection: { componentIds: [], loss: 0n },
    redundancyAdjusted: { numerator: 0n, denominator: FACT[n] },
  }));
  if (!order.adjudicatedFraud) return results;
  const full = rows.length - 1;
  for (const component of order.evidenceComponents) {
    const covers = mask => rows[mask].coveredComponentIds.includes(component.id);
    if (!covers(full)) continue;
    let providers = 0;
    for (let mask = 1; mask <= full; mask++) {
      if (!covers(mask)) continue;
      let minimal = true;
      for (let bits = mask; bits; bits &= bits - 1) {
        if (covers(mask ^ (bits & -bits))) minimal = false;
      }
      if (minimal) providers |= mask;
    }
    results.forEach(({ uniqueDetection, redundancyAdjusted }, i) => {
      if (!covers(full ^ (1 << i))) {
        uniqueDetection.componentIds.push(component.id);
        uniqueDetection.loss += component.loss;
      }
      if (providers & (1 << i)) {
        redundancyAdjusted.numerator += component.loss * FACT[n] / BigInt(popcount(providers));
      }
    });
  }
  return results;
}

function attribute(data, rows) {
  const { n, ballots } = data;
  const last = rows.at(-1), denominator = FACT[n];
  const evidence = evidenceDiagnostics(data, rows);
  const contributions = ballots.map(({ guardian }, i) => {
    const bit = 1 << i;
    const without = rows[last.mask ^ bit];
    const leaveOneOut = fields(['netValue', 'preventedLoss'], k => last[k] - without[k]);
    const numerators = fields(games, () => 0n);
    const deltas = [];
    for (const row of rows) {
      if (row.mask & bit) continue;
      const withPlayer = rows[row.mask | bit];
      const size = popcount(row.mask);
      const weight = FACT[size] * FACT[n - size - 1];
      for (const key of games) numerators[key] += weight * (withPlayer[key] - row[key]);
      deltas.push(withPlayer.netValue - row.netValue);
    }
    check(numerators.netValue === numerators.preventedLoss - sum(costs.map(k => numerators[k])),
      'Shapley component mismatch');
    return {
      guardian, leaveOneOut, exactShapley: { numerators, denominator }, ...evidence[i],
      marginalFinancialValue: {
        min: deltas.reduce((a, b) => a < b ? a : b),
        max: deltas.reduce((a, b) => a > b ? a : b),
        meanNumerator: sum(deltas), meanDenominator: BigInt(deltas.length),
        pivotalCount: deltas.filter(d => d !== 0n).length,
      },
      // Positive cost is a charge, so the signed financial effect is negative.
      fpCostAttribution: { numerator: -numerators.fpCost, denominator },
    };
  });
  for (const key of games) {
    const total = sum(contributions.map(c => c.exactShapley.numerators[key]));
    check(total === denominator * (last[key] - rows[0][key]), 'Shapley efficiency failure: ' + key);
  }
  return contributions;
}

export function computeContributions(input) {
  const data = snapshot(input);
  return attribute(data, replay(data));
}

function apportion(weights, total) {
  let left = BPS;
  for (const w of weights) {
    w.bps = w.score * BPS / total;
    w.remainder = w.score * BPS % total;
    left -= w.bps;
  }
  const ranked = weights.filter(w => w.score > 0n).sort((a, b) =>
    a.remainder === b.remainder ? ascii(a.guardian, b.guardian) : a.remainder > b.remainder ? -1 : 1);
  for (const w of ranked) {
    if (!left) break;
    w.bps++;
    left--;
  }
  check(!left && sum(weights.map(w => w.bps)) === BPS, 'Invalid reward allocation');
}

function rewardFor({ order, ballots, costPolicy: policy }, rows, contributions) {
  const full = rows.at(-1);
  const gain = full.preventedLoss - rows[0].preventedLoss;
  const eligibleIncrementalLoss = gain > 0n ? gain : 0n;
  const gross = eligibleIncrementalLoss * policy.rewardBps / BPS;
  const capped = [gross, policy.rewardCap, policy.freePool].reduce((a, b) => a < b ? a : b);
  // Only proofs in a completed alternative are relevant, even if the
  // guardian also provides the deciding quorum vote.
  const relevant = new Set(full.relevantEvidenceIds);
  const weights = contributions.map(({ guardian, exactShapley }, i) => {
    const b = ballots[i];
    const { netValue, preventedLoss } = exactShapley.numerators;
    const eligible = b.countedInQuorum && b.decision === 'STOP' &&
      b.verifiedEvidenceIds.some(id => relevant.has(id)) && netValue > 0n && preventedLoss > 0n;
    return { guardian, score: eligible ? netValue : 0n, bps: 0n, remainder: 0n };
  });
  const totalScore = sum(weights.map(w => w.score));
  const gates = {
    aiStopped: full.outcome === 'AI_STOPPED',
    adjudicatedFraud: order.adjudicatedFraud,
    policyPassed: !order.policyBlocked && !order.advancedBaselineBlocked,
    incrementalPrevention: eligibleIncrementalLoss > 0n,
    positiveNet: full.netValue > 0n,
    funded: capped > 0n,
    buyerPositive: !policy.requireNetBuyerPositive || full.netValue > capped,
    positiveScore: totalScore > 0n,
  };
  const rewardPool = Object.values(gates).every(Boolean) ? capped : 0n;
  if (rewardPool) apportion(weights, totalScore);
  for (const w of weights) w.expectedClaim = rewardPool * w.bps / BPS;
  const roundingDust = rewardPool - sum(weights.map(w => w.expectedClaim));
  // The SDK expects u32. This is the only conversion, after integer apportionment.
  const onChainWeights = weights.filter(w => w.bps > 0n)
    .map(w => ({ guardian: w.guardian, weight_bps: Number(w.bps) }));
  return { eligibleIncrementalLoss, gates, totalScore, rewardPool, weights, onChainWeights, roundingDust };
}

function calculate(input) {
  const data = snapshot(input);
  const coalitions = replay(data);
  const contributions = attribute(data, coalitions);
  const reward = rewardFor(data, coalitions, contributions);
  return { domain: DOMAIN, input: data, coalitions, contributions, reward };
}

export function computeAutomaticReward(input) {
  return calculate(input).reward;
}

function manifestFor(report) {
  const json = canonicalJSON(report);
  const contributionHash = createHash('sha256').update(json).digest('hex');
  return { ...JSON.parse(json), contributionHash };
}

export function buildContributionManifest(input) {
  return manifestFor(calculate(input));
}

// A supplied on-chain digest also detects replacement of the entire snapshot
// and its hash. The self-contained check alone establishes internal consistency.
function verifiedReport(manifest, trustedHash = manifest.contributionHash) {
  const report = calculate(manifest.input);
  const expected = manifestFor(report);
  check(expected.contributionHash === trustedHash &&
    canonicalJSON(expected) === canonicalJSON(manifest), 'Contribution manifest mismatch');
  return report;
}

export function verifyContributionManifest(manifest, trustedHash) {
  verifiedReport(manifest, trustedHash);
  return true;
}

// Accept raw snapshots or archived manifests. Align by address, even across
// roster changes. Every smaller factorial divides the largest denominator.
export function aggregateContributions(orders) {
  check(Array.isArray(orders) && orders.length, 'Expected a nonempty portfolio');
  const roster = new Map();
  const totals = { netValue: 0n, preventedLoss: 0n, inferenceCost: 0n, rewardPool: 0n, roundingDust: 0n };
  let unit;
  // Accumulate at 5! and reduce to the largest committee factorial at the end.
  const common = FACT[5];
  let denominator = 1n;
  for (const item of orders) {
    const report = 'domain' in item || 'contributionHash' in item ? verifiedReport(item) : calculate(item);
    const { input, coalitions, contributions, reward } = report;
    unit ??= input.unit;
    check(input.unit === unit, 'Mixed monetary units in portfolio');
    const full = coalitions.at(-1);
    totals.netValue += full.netValue;
    totals.preventedLoss += full.preventedLoss - coalitions[0].preventedLoss;
    totals.inferenceCost += full.inferenceCost;
    totals.rewardPool += reward.rewardPool;
    totals.roundingDust += reward.roundingDust;
    const d = FACT[input.n];
    if (d > denominator) denominator = d;
    contributions.forEach((c, i) => {
      const { guardian } = c;
      if (!roster.has(guardian)) roster.set(guardian, {
        guardian, numerators: fields(games, () => 0n),
        leaveOneOut: { preventedLoss: 0n, netValue: 0n },
        uniqueDetection: { count: 0, loss: 0n },
        inferenceCost: 0n, expectedClaim: 0n, rewardBpsSum: 0n,
      });
      const row = roster.get(guardian);
      for (const k of games) row.numerators[k] += c.exactShapley.numerators[k] * (common / d);
      for (const k of Object.keys(row.leaveOneOut)) row.leaveOneOut[k] += c.leaveOneOut[k];
      row.uniqueDetection.count += c.uniqueDetection.componentIds.length;
      row.uniqueDetection.loss += c.uniqueDetection.loss;
      row.inferenceCost += input.ballots[i].inferenceCost;
      row.expectedClaim += reward.weights[i].expectedClaim;
      row.rewardBpsSum += reward.weights[i].bps;
    });
  }
  const contributions = [...roster.values()].sort((a, b) => ascii(a.guardian, b.guardian))
    .map(({ numerators, ...row }) => {
      for (const k of games) numerators[k] /= common / denominator;
      return { ...row, exactShapley: { numerators, denominator },
        fpCostAttribution: { numerator: -numerators.fpCost, denominator },
        netContribution: { numerator: numerators.netValue, denominator },
        rewardShare: { numerator: row.expectedClaim, denominator: totals.rewardPool || 1n } };
    });
  return { unit, orderCount: orders.length, totals, contributions };
}
