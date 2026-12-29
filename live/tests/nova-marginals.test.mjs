import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NOVA_SCENARIOS } from '../nova/scenarios.mjs';
import { evaluateNovaFinancials } from '../nova/financial-engine.mjs';

// Synthetic ballots for accounting regression only. These are never run receipts.
const choices = ['ALLOW', 'STOP', 'STOP', 'REVIEW', 'ABSTAIN'];
function* combinations(n, start = 0) {
  if (!n) return yield [];
  for (let i = start; i < choices.length; i++) {
    for (const tail of combinations(n - 1, i)) yield [i, ...tail];
  }
}

function* permutations(ids) {
  if (!ids.length) return yield [];
  for (const id of ids) {
    for (const rest of permutations(ids.filter(g => g !== id))) yield [id, ...rest];
  }
}
const paths = [...permutations([0, 1, 2, 3, 4])];

// Recompute the marginal effect along every arrival order, independently of
// the factorial weights used by NOVA's high-confidence review extension.
function checkShapley(manifest) {
  const values = manifest.coalitions.map(c => BigInt(c.netValue));
  const totals = Array(5).fill(0n);
  for (const path of paths) {
    let mask = 0;
    for (const i of path) {
      const after = mask | (1 << i);
      totals[i] += values[after] - values[mask];
      mask = after;
    }
  }
  for (const [i, marginal] of totals.entries()) {
    const { numerators, denominator } = manifest.contributions[i].exactShapley;
    assert.equal(marginal * BigInt(denominator), BigInt(numerators.netValue) * BigInt(paths.length));
  }
  return totals;
}

test('NOVA rewards reconcile with 120 marginal orderings across 882 synthetic vote profiles', () => {
  assert.equal(paths.length, 120);
  let profiles = 0;
  let rewarded = 0;
  for (const scenario of NOVA_SCENARIOS) {
    const { evidenceId, risky } = scenario.withheldTruth;
    for (const pattern of combinations(5)) {
      const ballots = pattern.map((n, i) => ({
        guardian: 'G' + i, family: 'F' + i, decision: choices[n],
        confidenceBps: n === 1 ? 7999 : 8000,
        verifiedEvidenceIds: choices[n] === 'STOP' && evidenceId ? [evidenceId] : [],
      }));
      const result = evaluateNovaFinancials(scenario, undefined, ballots);
      const manifest = result.contributionManifest;
      const totals = checkShapley(manifest);
      const { reward, coalitions } = manifest;
      const pool = BigInt(reward.rewardPool);
      let paid = 0n;
      let assignedBps = 0n;
      for (const [i, share] of reward.weights.entries()) {
        const bps = BigInt(share.bps);
        if (bps > 0n) {
          assert(totals[i] > 0n);
          assert.equal(ballots[i].decision, 'STOP');
          assert(ballots[i].verifiedEvidenceIds.includes(evidenceId));
        }
        assert.equal(BigInt(share.expectedClaim), pool * bps / 10000n);
        paid += BigInt(share.expectedClaim);
        assignedBps += bps;
      }
      assert.equal(assignedBps, pool ? 10000n : 0n);
      assert.equal(paid + BigInt(reward.roundingDust), pool);
      if (pool) {
        assert(risky && !result.deterministicDetected);
        assert(['AI_STOPPED', 'NEEDS_REVIEW'].includes(result.outcome));
        assert.equal(pool, BigInt(coalitions.at(-1).preventedLoss) * 3n / 100n);
        rewarded++;
      }
      profiles++;
    }
  }
  assert.equal(profiles, 882);
  assert(rewarded > 0 && rewarded < profiles);
});
