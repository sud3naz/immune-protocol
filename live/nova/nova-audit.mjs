// Standalone replay. Never imports the coordinator, opens a key or loads a model.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import {
  Address,
  Asset,
  Keypair,
  Networks,
  StrKey,
  TransactionBuilder,
  hash,
  scValToNative,
  xdr,
} from '@stellar/stellar-sdk';
import { addr, preflightRead, read, server } from '../dist/core.js';
import { pinnedCode, u } from '../dist/seven.js';
import {
  clean13,
  contextHash13 as digest,
  epochAnswerHash13,
  examCommitHash13,
  findingPayloadXdr13,
  testnet13,
} from '../dist/thirteen.js';
import { verifyEvidence13Val, redactContext13Val } from '../dist/thirteen-val.js';
import { wasm13Nova, WASM13_NOVA_SHA256 } from '../dist/thirteen-nova.js';
import {
  NOVA_TREASURY,
  NOVA_VENDORS,
  NOVA_EXAM_CASES,
  NOVA_SHADOW_CASES,
  NOVA_SCENARIOS,
  STROOPS_PER_SIMULATED_USD,
  simulatedUsdToStroops as scale,
} from './scenarios.mjs';
import { evalNovaDeterministicB, evaluateNovaFinancials } from './financial-engine.mjs';

export const policy = {
  vote_secs: 120,
  veto_secs: 30,
  reward_bps: 300,
  shadow_min_correct: 2,
  min_quorum: 2,
  require_diversity: true,
  screening_fee: '1000',
};
export const treasury = { ...NOVA_TREASURY, stroopsPerSimulatedUsd: STROOPS_PER_SIMULATED_USD };
export const profiles = [
  [
    'Payment Intelligence',
    'Qwen2.5-3B-Instruct',
    'qwen2.5-3b-instruct-q4_k_m.gguf',
    'Compare invoices, prior payments, obligations and periods.',
  ],
  [
    'Behavioral Intelligence',
    'Llama-3.2-3B-Instruct',
    'Llama-3.2-3B-Instruct-Q4_K_M.gguf',
    'Check unusual urgency, social engineering and authorization changes.',
  ],
  [
    'Document Intelligence',
    'Gemma-2-2B-IT',
    'gemma-2-2b-it-Q4_K_M.gguf',
    'Compare signed terms, delivery milestones and acceptance evidence.',
  ],
  [
    'Transaction Intelligence',
    'Phi-3.5-mini-instruct',
    'Phi-3.5-mini-instruct-Q4_K_M.gguf',
    'Compare the proposed operation and destination with authorized intent.',
  ],
  [
    'Independent Reviewer',
    'Granite-3.1-2B-Instruct',
    'granite-3.1-2b-instruct-Q4_K_M.gguf',
    'Check all contradictions independently and protect valid amendments from false holds.',
  ],
].map(([name, family, modelFile, focus], i) => ({
  id: 'G' + (i + 1),
  name,
  family,
  modelFile,
  focus,
  specialtyMask: 1 << i,
}));
const roster = profiles.map((g) => g.id);
const roles = ['owner', 'book', 'payee', 'relayer', ...roster];
const hex = (b) => Buffer.from(b).toString('hex');
const sha = (b) => hex(hash(Buffer.from(b)));
const eq = assert.deepEqual;
export const currencyHash = sha(treasury.unit);
export const truth = hex(NOVA_EXAM_CASES.map((c) => Number(c.withheldTruth.risky)));
export const pools = ['funds', 'pool', 'locked', 'escrow', 'screening_pool', 'screening_locked'];
export const states = { 1: 'PAID', 2: 'AI_STOPPED', 3: 'INCONCLUSIVE', 7: 'POLICY_HELD', 8: 'NEEDS_REVIEW' };
const actions = ['ALLOW', 'STOP', 'REVIEW', 'ABSTAIN'];
const sum = (list) => list.reduce((n, x) => n + BigInt(x), 0n);
const dollars = (n) => Math.round(n * 1e6) / 1e6;

// Shared deterministic encodings for the coordinator and independent XDR replay.
// The vault requires nine observations. Duplicate all but the last sample,
// preserving both the median and the median absolute deviation of the five.
export function samples(vendor) {
  const values = vendor.rollingAmounts;
  assert.equal(values.length, 5);
  return [...values.slice(0, -1), ...values].map(scale);
}

// MCP binds amount to the queued stroops. Keep all numeric monetary fields
// in the same units, leaving original document strings untouched for citation.
export function orderContext(s) {
  const ctx = structuredClone(s.context);
  for (const row of [ctx, ctx.po, ctx.proposedTx, ...ctx.priorPaid, ...ctx.credits, ...ctx.advances]) {
    for (const k of ['amount', 'limit', 'remaining', 'applied', 'unitPrice'])
      if (row?.[k] != null) row[k] = scale(row[k]);
  }
  eq(ctx, redactContext13Val(ctx));
  assert.equal(ctx.amount, s.testnetAmountStroops);
  return ctx;
}

export function baselineFor(s, shadow) {
  const result = evalNovaDeterministicB(s);
  // Probation is an isolated quorum test. Commit B's actual verdict as
  // advisory so the duplicate reference cannot preempt shadow settlement.
  return {
    blocked: !shadow && result.blocked,
    reasons: result.reasons,
    ...(shadow ? { advisoryBlocked: result.blocked } : {}),
    hash: digest({ input: s.modelVisible, result, shadow }),
  };
}
export function describe(s) {
  const { contractTerms, deliveryProof, priorPaid, po, proposedTx, message } = s.context;
  return {
    scenarioId: s.id,
    title: s.title,
    vendor: s.vendor,
    vendorId: s.vendorId,
    requestedPaymentUsd: s.requestedPaymentUsd,
    legitimateObligationUsd: s.withheldTruth.legitimateObligationUsd,
    financialExposureUsd: s.withheldTruth.exposureUsd,
    estimatedPreventableLossUsd: s.withheldTruth.preventableLossUsd,
    lossType: s.withheldTruth.lossType,
    testnetAmountStroops: String(s.testnetAmountStroops),
    documents: { contractTerms, deliveryProof: deliveryProof ?? [], priorPaid, po, proposedTx, message },
  };
}
export function decisionFields(raw, verified) {
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    /* malformed model outputs stay visible as rejections */
  }
  const { confidenceBps, citedRecordId, verifiedQuote, valid, rejectionReason } = verified;
  return {
    decision: actions[verified.decision],
    finding: parsed?.finding ?? null,
    confidenceBps,
    citedRecordId,
    verifiedQuote,
    reasoning: parsed?.reasoning ?? '',
    valid,
    rejectionReason,
  };
}

export function economics(s, baseline, guardians, decisions) {
  // Keep the five-player game even when some identities did not qualify.
  const ballots = guardians.map((g) => {
    const d = decisions.find((x) => x.id === g.id);
    return {
      guardian: g.account,
      family: g.family,
      verified: d?.verified ?? { valid: false },
      countedInQuorum: d?.countedInQuorum ?? false,
      ...(!d ? { inferenceCostUsd: 0, screeningFeeUsd: 0 } : {}),
    };
  });
  const { contributionManifest: cm, ...financials } = evaluateNovaFinancials(s, baseline, ballots);
  assert.equal(cm.coalitions.length, 32);
  const weights = cm.reward.onChainWeights;
  const loss = BigInt(scale(financials.estimatedPreventableLossUsd));
  const rewardPool = weights.length ? (loss * 300n) / 10000n : 0n;
  // Convert micro-USD to stroops and floor each on-chain claim separately.
  assert.equal(rewardPool * 10000n, BigInt(cm.reward.rewardPool));
  assert.equal(
    weights.reduce((n, w) => n + w.weight_bps, 0),
    weights.length ? 10000 : 0,
  );
  const shares = guardians.map((g, i) => {
    const weightBps = weights.find((w) => w.guardian === g.account)?.weight_bps ?? 0;
    const { numerators, denominator } = cm.contributions[i].exactShapley;
    return {
      weightBps,
      bountyStroops: String((rewardPool * BigInt(weightBps)) / 10000n),
      shapleyNetUsd: Number(numerators.netValue) / Number(denominator) / 1e6,
    };
  });
  return {
    financials,
    shares,
    deductions: String(BigInt(s.testnetAmountStroops) - loss),
    evidence: digest(cm.input.order.evidenceComponents),
    contribution: {
      contributionHash: cm.contributionHash,
      rewardPoolStroops: String(rewardPool),
      paidStroops: String(sum(shares.map((x) => x.bountyStroops))),
      weights,
    },
  };
}
export function reputation(c, eligible) {
  return {
    tier: c?.tier ?? null,
    eligible,
    tp: c?.tp ?? 0,
    fp: c?.fp ?? 0,
    tn: c?.tn ?? 0,
    fn: c?.fn_count ?? 0,
  };
}
export function shadowResult(c) {
  return { correct: c?.shadow_correct ?? 0, total: c?.shadow_total ?? 0, promoted: c?.tier === 1 };
}
export function summarize(m) {
  const { scenarios, transactions, claims, guardians, afterExam, after } = m;
  const total = (f) => dollars(scenarios.reduce((n, o) => n + f(o.financials), 0));
  const paid = sum(scenarios.map((o) => o.settlement.payeeTransferStroops));
  const bounty = sum(claims.filter((c) => c.orderId !== null).map((c) => c.expected));
  const screening = sum(claims.filter((c) => c.orderId === null).map((c) => c.expected));
  const totals = {
    transactions: transactions.length,
    totalFeesStroops: String(sum(transactions.map((t) => t.fee))),
    qualifiedCount: guardians.filter((g) => g.exam.admitted).length,
    simulatedExposureUsd: total((f) => f.financialExposureUsd),
    estimatedPreventedLossUsd: total((f) => f.estimatedPreventedLossInSimulation.amountUsd),
    advancedRulesNetBenefitUsd: total((f) => f.advancedRulesNetBenefitUsd),
    hybridNetBenefitUsd: total((f) => f.estimatedNetFinancialBenefitUsd),
    aiIncrementalValueUsd: total((f) => f.aiIncrementalValueUsd),
    testnetPaidToPayeeStroops: String(paid),
    testnetBountyPaidStroops: String(bounty),
    testnetScreeningPaidStroops: String(screening),
    testnetTotalGuardianPaidStroops: String(bounty + screening),
  };
  const netScores = guardians.map((g) =>
    Math.max(
      0,
      scenarios.reduce((n, o) => n + (o.guardianDecisions.find((d) => d.id === g.id)?.shapleyNetUsd ?? 0), 0),
    ),
  );
  const positive = netScores.reduce((a, b) => a + b, 0);
  const perGuardian = guardians.map(({ id, account }, i) => {
    const mine = claims.filter((c) => c.g === id);
    const screeningStroops = mine.find((c) => c.orderId === null)?.expected ?? '0';
    const totalPaid = sum(mine.map((c) => c.expected));
    const delta = BigInt(after.balances[id]) - BigInt(afterExam.balances[id]);
    const fees = sum(
      transactions
        .slice(afterExam.txCount)
        .filter((t) => t.feeSource === account)
        .map((t) => t.fee),
    );
    assert.equal(delta, totalPaid - fees);
    return {
      bountyStroops: String(totalPaid - BigInt(screeningStroops)),
      screeningStroops,
      totalPaidStroops: String(totalPaid),
      postExamBalanceDeltaStroops: String(delta),
      shapleySharePct: positive ? (100 * netScores[i]) / positive : 0,
      simulatedRewardUsd: dollars(
        scenarios.reduce(
          (n, o) =>
            n +
            (o.financials.guardianRewardUsd *
              (o.guardianDecisions.find((d) => d.id === id)?.weightBps ?? 0)) /
              10000,
          0,
        ),
      ),
    };
  });
  assert.equal(BigInt(after.balances.payee) - BigInt(m.before.balances.payee), paid);
  assert.equal(
    BigInt(after.balances.vault) - BigInt(m.before.balances.vault),
    121000000n - paid - bounty - screening,
  );
  assert.equal(after.policy.screening_locked, '0');
  return { totals, perGuardian };
}

const val = (x) => clean13(scValToNative(x));
const address = (x) => Address.fromScAddress(x).toString();
const eligible = (c) => !!c?.active && (c.tn + c.fp < 4 || (c.tn + 1) * 10000 >= 7000 * (c.tn + c.fp + 2));
function verifyQuote(context, p) {
  const verified = verifyEvidence13Val(context, p.raw, { strictSemantic: true });
  eq(p.verified, verified);
  if (verified.valid && (verified.decision === 1 || verified.decision === 2)) {
    assert(verified.verifiedQuote && Array.from(verified.verifiedQuote).length >= 8);
  }
  return verified;
}

export async function verifyRun(m, archive, offline) {
  const { accounts, asset, vault, guardians, transactions } = m;
  const orders = [...m.shadowOrders, ...m.scenarios];
  assert.equal(m.version, 'v13-nova');
  assert.equal(m.complete, true, 'Incomplete run');
  assert.equal(m.network, 'Testnet');
  assert.equal(m.wasm, '58b2ab6b0d5d345d61e757d24a7fe6100af3a93853e3d18f9034871235629b30');
  assert.equal(m.wasm, WASM13_NOVA_SHA256);
  assert.equal(sha(wasm13Nova()), m.wasm);
  eq(m.simulatedTreasury, treasury);
  eq(m.constructor, policy);
  assert.equal(asset, Asset.native().contractId(Networks.TESTNET));
  assert.equal(new Set(roles.map((g) => accounts[g])).size, roles.length);
  eq(
    guardians.map((g) => g.id),
    roster,
  );
  assert.equal(new Set(guardians.map((g) => g.modelSha256)).size, 5);
  const pids = guardians.flatMap((g) => [g.pid, g.mcpPid]);
  assert(pids.every((n) => Number.isSafeInteger(n) && n > 0) && new Set(pids).size === 10);
  if (!offline) {
    await testnet13();
    await preflightRead(() => pinnedCode(vault, m.wasm));
  }
  const calls = new Map(),
    seen = new Set();
  const entries = new Map();
  const state = (...key) => entries.get(JSON.stringify(key));
  const balances = Object.fromEntries([...roles, 'vault'].map((g) => [g, 0n]));
  const roleFor = (a) => (a === vault ? 'vault' : roles.find((g) => accounts[g] === a));
  const snapshots = [m.before, m.afterExam, m.after];
  // Replay each bucket independently. A compensating error between two
  // reserves would be invisible in the aggregate token balance alone.
  const expectedPools = Object.fromEntries(pools.map((k) => [k, 0n]));
  function checkAccounting(count) {
    const policy = state('Config');
    const { method, args, receipt, tag } = calls.get(transactions[count - 1].tag);
    const p = expectedPools;
    if (method === 'fund') {
      [p.funds, p.pool, p.screening_pool] = args.map(BigInt);
    } else if (method === 'queue') {
      p.funds -= BigInt(args[3]);
      p.escrow += BigInt(args[3]);
    } else if (method === 'settle') {
      const amount = BigInt(state('Bill', args[0]).amount);
      p.escrow -= amount;
      if (receipt !== 1) p.funds += amount;
    } else if (method === 'record_outcome') {
      const [id, who, fraud] = args;
      const vote = state('Vote', id, who);
      if (vote.decision === (fraud ? 1 : 0)) {
        p.screening_pool -= BigInt(policy.screening_fee);
        p.screening_locked += BigInt(policy.screening_fee);
      }
    } else if (method === 'assess') {
      p.pool -= BigInt(receipt);
      p.locked += BigInt(receipt);
    } else if (method === 'claim') p.locked -= BigInt(receipt);
    else if (method === 'claim_screening') p.screening_locked -= BigInt(receipt);
    if (policy) {
      for (const k of pools) assert.equal(BigInt(policy[k]), p[k], tag + ' ' + k);
      assert(pools.every((k) => BigInt(policy[k]) >= 0n));
      assert.equal(
        pools.reduce((n, k) => n + BigInt(policy[k]), 0n),
        balances.vault,
        'Six-pool mismatch at tx ' + count,
      );
    }
    for (const s of snapshots.filter((s) => s.txCount === count)) {
      eq(s.policy, policy);
      eq(s.balances, clean13(balances), 'Balance mismatch at tx ' + count);
    }
  }

  function applyWrites(changes) {
    const writes = new Map();
    for (const c of changes) {
      const d = (c.created ?? c.updated)?.data?.contractData;
      if (!d || address(d.contract) !== vault) continue;
      if (d.val.instance) {
        for (const item of d.val.instance.storage ?? [])
          writes.set(JSON.stringify(val(item.key)), val(item.val));
      } else writes.set(JSON.stringify(val(d.key)), val(d.val));
    }
    for (const [k, value] of writes) entries.set(k, value);
    return (...key) => writes.get(JSON.stringify(key));
  }
  async function decode(info, index) {
    const { tag, feeSource, hash: id, fee, ledger } = info;
    assert(!seen.has(id) && !calls.has(tag) && Number.isSafeInteger(ledger) && ledger > 0, tag);
    if (index) assert(ledger >= transactions[index - 1].ledger, tag + ' ledger regression');
    seen.add(id);
    const raw = archive[id];
    assert.equal(digest(raw), info.archiveHash, tag + ' archive mismatch');
    assert.equal(info.explorer, 'https://stellar.expert/explorer/testnet/tx/' + id);
    let metaB64 = raw.resultMetaXdr;
    if (!offline) {
      const live = await preflightRead(() => server.getTransaction(id));
      assert.equal(live.status, 'SUCCESS', tag);
      assert.equal(live.ledger, ledger);
      for (const field of ['envelopeXdr', 'resultXdr'])
        assert.equal(live[field].toXdr('base64'), raw[field], tag + ' ' + field);
      // Decode live resultMetaXdr directly; per-replica diagnostic invoke_time_nsecs can differ.
      metaB64 = live.resultMetaXdr.toXdr('base64');
      const archived = xdr.TransactionMeta.fromXdr(raw.resultMetaXdr, 'base64').v4;
      const current = xdr.TransactionMeta.fromXdr(metaB64, 'base64').v4;
      const normOps = (ops) =>
        ops.map((op) => ({
          changes: op.changes.map((c) => c.toXdr('base64')).sort(),
          events: (op.events ?? []).map((e) => e.toXdr('base64')),
        }));
      eq(normOps(current.operations), normOps(archived.operations), tag);
      eq(
        current.sorobanMeta?.returnValue?.toXdr('base64'),
        archived.sorobanMeta?.returnValue?.toXdr('base64'),
        tag,
      );
      info = { ...info, closeTime: Number(live.createdAt) };
    }
    const outer = TransactionBuilder.fromXDR(raw.envelopeXdr, Networks.TESTNET);
    const tx = outer.innerTransaction ?? outer;
    const result = xdr.TransactionResult.fromXdr(raw.resultXdr, 'base64');
    const meta = xdr.TransactionMeta.fromXdr(metaB64, 'base64').v4;
    assert.equal(hex(outer.hash()), id);
    assert.equal(info.account, tx.source);
    assert.equal(feeSource, outer.feeSource ?? tx.source);
    assert.equal(fee, String(result.feeCharged));
    assert(BigInt(fee) > 0n && BigInt(fee) <= BigInt(outer.fee));
    const outcome = outer.innerTransaction ? result.result.innerResultPair.result.result : result.result;
    assert.equal(outcome.type, 'txSuccess', tag);
    assert.equal(meta.operations.length, tx.operations.length);
    if (tag.startsWith('friendbot/')) {
      const g = tag.split('/')[1];
      assert(roles.includes(g) && balances[g] === 0n);
      const created = meta.operations
        .flatMap((op) => op.changes)
        .map((c) => c.created?.data.account)
        .find((a) => a && StrKey.encodeEd25519PublicKey(a.accountId.ed25519.value) === accounts[g]);
      assert(created && BigInt(created.balance) > 0n, tag);
      balances[g] = BigInt(created.balance);
      calls.set(tag, info);
      return;
    }
    assert.equal(outer, tx);
    const payer = roleFor(feeSource);
    assert(payer && tx.signatures.length === 1 && tx.operations.length === 1);
    assert(Keypair.fromPublicKey(feeSource).verify(tx.hash(), tx.signatures[0].signature), tag);
    const payerBefore = String(balances[payer]);
    balances[payer] -= BigInt(fee);
    const op = tx.operations[0];
    assert.equal(op.type, 'invokeHostFunction');
    assert(!op.source || op.source === tx.source);
    const { events, changes } = meta.operations[0];
    const returnValue = meta.sorobanMeta?.returnValue ?? xdr.ScVal.scvVoid();
    const preimage = new xdr.InvokeHostFunctionSuccessPreImage({ returnValue, events });
    assert.equal(
      sha(preimage.toXDR()),
      hex(outcome.results[0].tr.invokeHostFunctionResult.success.value),
      tag,
    );
    eq(val(returnValue), info.receipt, tag);
    const transfers = events
      .filter((e) => e.type.name === 'contract')
      .map((e) => {
        assert.equal(StrKey.encodeContract(e.contractId.value), asset);
        const fields = [...e.body.v0.topics.map(val), val(e.body.v0.data)];
        const [, from, to, , amount] = fields;
        assert(roleFor(from) && roleFor(to) && BigInt(amount) > 0n);
        balances[roleFor(from)] -= BigInt(amount);
        balances[roleFor(to)] += BigInt(amount);
        return fields;
      });
    const get = applyWrites(changes);
    let args = [],
      method = tag;
    if (tag === 'upload') {
      assert.equal(sha(op.func.wasm), m.wasm);
      assert.equal(info.receipt, m.wasm);
    } else if (tag === 'deploy') {
      const { contractIdPreimage, constructorArgs, executable } = op.func.createContractV2;
      assert.equal(hex(executable.wasmHash.value), m.wasm);
      assert.equal(address(contractIdPreimage.fromAddress.address), accounts.owner);
      const pre = xdr.HashIdPreimage.envelopeTypeContractId(
        new xdr.HashIdPreimageContractId({
          networkId: hash(Buffer.from(Networks.TESTNET)),
          contractIdPreimage,
        }),
      );
      assert.equal(StrKey.encodeContract(hash(pre.toXDR())), vault);
      assert.equal(info.receipt, vault);
      args = constructorArgs.map(val);
    } else {
      const call = op.func.invokeContract;
      assert.equal(address(call.contractAddress), vault);
      method = Buffer.from(call.functionName.bytes).toString();
      args = call.args.map(val);
    }
    calls.set(tag, {
      ...info,
      args,
      method,
      get,
      transfers,
      payer,
      index,
      payerBefore,
      payerAfter: String(balances[payer]),
    });
  }
  for (const [i, tx] of transactions.entries()) {
    await decode(tx, i);
    checkAccounting(i + 1);
  }
  eq([...seen].sort(), Object.keys(archive).sort());
  assert.equal(m.after.txCount, transactions.length);
  assert(
    snapshots.every((s) => Number.isInteger(s.txCount) && s.txCount > 0 && s.txCount <= transactions.length),
  );
  function take(tag, payer, method = tag, args, transfer) {
    const tx = calls.get(tag);
    assert(tx, 'Missing ' + tag);
    calls.delete(tag);
    assert.equal(tx.payer, payer, tag);
    assert.equal(tx.method, method, tag);
    if (args) eq(tx.args, args, tag);
    eq(tx.transfers, transfer ? [['transfer', transfer[0], transfer[1], 'native', transfer[2]]] : [], tag);
    return tx;
  }

  for (const g of roles) assert(calls.delete('friendbot/' + g));
  take('upload', 'owner');
  const deploy = take('deploy', 'owner', 'deploy', [
    accounts.owner,
    accounts.book,
    asset,
    120,
    30,
    3600,
    600,
    300,
    '20000000',
    2,
    true,
    true,
    2,
    '1000',
  ]);
  assert.equal(m.before.txCount, deploy.index + 1);
  take('fund', 'owner', 'fund', ['100000000', '20000000', '1000000'], [accounts.owner, vault, '121000000']);
  for (const vendor of Object.values(NOVA_VENDORS)) {
    take('vendor/' + vendor.id, 'owner', 'register_vendor', [
      digest(['vendor', vendor.id]),
      accounts.payee,
      samples(vendor).map(String),
      String(scale(vendor.policy.singleCap)),
      String(scale(vendor.policy.budgetCap)),
      currencyHash,
    ]);
  }

  const cases = NOVA_EXAM_CASES.map((c) => c.context);
  const reveal = take('reveal_epoch', 'owner');
  eq(reveal.args.slice(0, 3), [accounts.owner, 0, truth]);
  const open = take('open_epoch', 'owner', 'open_epoch', [
    digest(cases),
    epochAnswerHash13(vault, 0, truth, reveal.args[3]),
    4,
    2,
    2,
    1200,
  ]);
  assert.equal(open.receipt, 0);
  const credentials = {};
  for (const [i, g] of guardians.entries()) {
    const { id, name, family, modelFile, specialtyMask } = profiles[i];
    const who = accounts[id],
      exam = g.exam,
      model = g.modelSha256;
    eq(
      [g.account, g.name, g.family, g.modelFile, g.specialtyMask],
      [who, name, family, modelFile, specialtyMask],
    );
    assert.equal(exam.predictions.length, 4);
    const stops = exam.predictions.map((p, j) => verifyQuote(cases[j], p).decision === 1);
    const answers = hex(stops.map(Number));
    const grade = take('grade/' + id, id, 'grade_exam');
    eq(grade.args.slice(0, 3), [who, 0, answers]);
    const commit = take('commit/' + id, id, 'commit_exam', [
      who,
      hex(Keypair.fromPublicKey(who).rawPublicKey()),
      0,
      model,
      sha(family),
      specialtyMask,
      examCommitHash13(vault, who, 0, model, sha(family), specialtyMask, answers, grade.args[3]),
    ]);
    assert(open.index < commit.index && commit.index < reveal.index && reveal.index < grade.index);
    eq([exam.commitTx, exam.gradeTx], [commit.hash, grade.hash]);
    const tp = stops.filter((stop, j) => stop && NOVA_EXAM_CASES[j].withheldTruth.risky).length;
    const tn = stops.filter((stop, j) => !stop && !NOVA_EXAM_CASES[j].withheldTruth.risky).length;
    const admitted = tp === 2 && tn === 2;
    // The contract grades a binary STOP mask. For admission, also require
    // a verified, unambiguous decision for every case, as in the browser.
    if (admitted) {
      assert(exam.predictions.every(p => p.verified.valid && [0, 1].includes(p.verified.decision)),
        'NOVA admission requires four verified binary decisions');
    }
    eq([exam.tp, exam.tn, exam.admitted], [tp, tn, admitted]);
    eq(
      [grade.receipt.last_exam_tp, grade.receipt.last_exam_tn, grade.receipt.active, grade.receipt.tier],
      [tp, tn, admitted, 0],
    );
    credentials[id] = grade.get('Guardian', who) ?? null;
    eq(credentials[id], admitted ? grade.receipt : null);
    if (i === 4) assert.equal(m.afterExam.txCount, grade.index + 1);
  }
  const expectedClaims = new Map();
  const net = { payer: accounts.owner, vault, asset };
  const query = async (target, method, ...args) => clean13((await read(net, target, method, ...args)).data);
  assert.equal(m.shadowOrders.length, NOVA_SHADOW_CASES.length);
  assert.equal(m.scenarios.length, NOVA_SCENARIOS.length);
  let nextIndex = m.afterExam.txCount;
  for (const [id, s] of [...NOVA_SHADOW_CASES, ...NOVA_SCENARIOS].entries()) {
    const o = orders[id],
      shadow = id < NOVA_SHADOW_CASES.length;
    const { txs, timing, guardianDecisions: decisions, settlement } = o;
    assert.equal(o.orderId, id);
    for (const [key, value] of Object.entries(describe(s))) eq(o[key], value, key);
    const baseline = baselineFor(s, shadow),
      context = orderContext(s),
      fraud = s.withheldTruth.risky;
    eq(o.deterministicB, baseline);
    const tag = s.id + '/';
    const queue = take(tag + 'queue', 'owner', 'queue', [
      context.vendorToken,
      digest([vault, s.modelVisible.reference]),
      accounts.payee,
      String(context.amount),
      digest(context),
      currencyHash,
      baseline.blocked,
      baseline.hash,
    ]);
    eq(
      [queue.index, queue.hash, queue.receipt, queue.ledger],
      [nextIndex, txs.queue, id, timing.queueLedger],
    );
    const bill = queue.get('Bill', id);
    if (!offline) assert.equal(queue.closeTime, Number(bill.started));
    assert(bill.state === 0 && Number(bill.end) === Number(bill.started) + 120);
    eq(
      [bill.context_hash, bill.amount, bill.baseline_hash, bill.baseline_blocked],
      [digest(context), String(context.amount), baseline.hash, baseline.blocked],
    );
    const online = guardians.filter(
      (g) => eligible(credentials[g.id]) && credentials[g.id].tier === (shadow ? 0 : 1),
    );
    assert(online.length > 0);
    eq(
      decisions.map((d) => d.id),
      online.map((g) => g.id),
    );
    const { queueConfirmMs, workerWallMs, bundleWallMs, bundleLedger, bundleCloseTime } = timing;
    assert(Number.isSafeInteger(queueConfirmMs) && queueConfirmMs > 0 && workerWallMs > 0);
    let previous = queueConfirmMs;
    const findings = [];
    for (const [i, d] of decisions.entries()) {
      const g = online[i];
      assert.equal(d.family, g.family);
      assert(Number.isInteger(d.observedLedger) && d.observedLedger >= queue.ledger);
      assert(
        Number.isSafeInteger(d.inferStartMs) &&
          d.inferStartMs > queueConfirmMs &&
          d.inferStartMs >= previous &&
          d.inferEndMs >= d.inferStartMs &&
          d.inferEndMs <= queueConfirmMs + workerWallMs &&
          d.inferMs >= 0,
      );
      previous = d.inferEndMs;
      assert.equal(d.postQueueMs, d.inferStartMs - queueConfirmMs);
      const verified = verifyQuote(context, d);
      for (const [key, value] of Object.entries(decisionFields(d.raw, verified))) eq(d[key], value, key);
      if (!verified.valid) {
        eq([d.signedFinding, d.signLedger, d.countedInQuorum], [null, null, false]);
        continue;
      }
      const f = d.signedFinding;
      assert(
        f &&
          Number.isInteger(d.signLedger) &&
          d.signLedger >= queue.ledger &&
          d.signLedger <= bundleLedger &&
          d.observedLedger <= bundleLedger,
      );
      eq(
        [f.guardian, f.model, f.decision, f.finding_code, f.confidence_bps, f.evidence_root],
        [
          g.account,
          g.modelSha256,
          verified.decision,
          verified.findingCode,
          verified.confidenceBps,
          verified.evidenceRoot,
        ],
      );
      const payload = findingPayloadXdr13(
        vault,
        id,
        bill.reference,
        bill.context_hash,
        f.guardian,
        f.model,
        f.decision,
        f.finding_code,
        f.confidence_bps,
        f.evidence_root,
        f.nonce,
      );
      assert(Keypair.fromPublicKey(f.guardian).verify(payload, Buffer.from(f.sig, 'hex')));
      findings.push(f);
    }

    let bundle;
    if (findings.length) {
      bundle = take(tag + 'bundle', 'relayer', 'submit_findings_bundle', [id, findings]);
      eq([bundle.hash, bundle.ledger, bundle.receipt], [txs.bundle, bundleLedger, findings.length]);
      assert(
        timing.timely === true &&
          bundleWallMs >= workerWallMs &&
          bundleLedger > queue.ledger &&
          bundleCloseTime >= Number(bill.started) &&
          bundleCloseTime < Number(bill.end),
      );
      if (!offline) assert.equal(bundle.closeTime, Number(bundleCloseTime));
    } else eq([txs.bundle, bundleLedger, bundleWallMs, timing.timely], [null, null, null, false]);
    const transfer = settlement.state === 'PAID' ? [vault, accounts.payee, bill.amount] : undefined;
    const settle = take(tag + 'settle', 'relayer', 'settle', [id], transfer);
    const settled = settle.get('Bill', id);
    assert(settle.ledger > (bundle ?? queue).ledger && Number(settled.settled) >= Number(bill.end));
    eq([settle.hash, settle.receipt], [txs.settle, settled.state]);
    eq(settlement, {
      state: states[settled.state],
      payeeTransferStroops: transfer ? bill.amount : '0',
      adjudicatedFraud: fraud,
    });
    if (shadow) assert.equal(settlement.state, 'INCONCLUSIVE');
    const adjudicate = take(tag + 'adjudicate', 'book', 'adjudicate', [id, fraud]);
    assert.equal(txs.adjudicate, adjudicate.hash);
    assert.equal(adjudicate.get('Bill', id).adjudicated_fraud, fraud);
    assert(adjudicate.index > settle.index);
    for (const g of guardians) {
      const who = g.account,
        d = decisions.find((x) => x.id === g.id);
      const vote = bundle?.get('Vote', id, who);
      assert.equal(!!vote, !!d?.signedFinding);
      if (!vote) continue;
      for (const k of ['model', 'decision', 'finding_code', 'confidence_bps', 'evidence_root'])
        eq(vote[k], d.signedFinding[k]);
      eq([vote.counted_in_quorum, d.countedInQuorum], [!shadow, !shadow]);
      const outcome = take(tag + 'outcome/' + g.id, 'book', 'record_outcome', [id, who, fraud]);
      assert(outcome.index > adjudicate.index);
      eq(outcome.get('Vote', id, who), { ...vote, graded: true });
      const old = credentials[g.id];
      const correct = vote.decision === (fraud ? 1 : 0);
      const counter = fraud ? (vote.decision === 1 ? 'tp' : 'fn_count') : vote.decision === 1 ? 'fp' : 'tn';
      const changed = {
        ...old,
        [counter]: old[counter] + 1,
        screening_owed: String(BigInt(old.screening_owed) + (correct ? 1000n : 0n)),
      };
      if (shadow) {
        changed.shadow_correct += Number(correct);
        changed.shadow_total++;
        if (changed.shadow_correct === 2) changed.tier = 1;
      }
      credentials[g.id] = outcome.get('Guardian', who);
      eq(credentials[g.id], changed);
    }
    if (id === NOVA_SHADOW_CASES.length - 1)
      for (const g of guardians) eq(g.shadow, shadowResult(credentials[g.id]));

    const { financials, shares, deductions, evidence, contribution } = economics(
      s,
      baseline,
      guardians,
      decisions,
    );
    eq(o.financials, financials);
    eq(o.contribution, contribution);
    assert.equal(financials.outcome, settlement.state);
    const { contributionHash, weights, rewardPoolStroops, paidStroops } = contribution;
    const assessed = weights.length > 0;
    const record = assessed
      ? take(tag + 'assess', 'book', 'assess', [
          id,
          null,
          deductions,
          evidence,
          digest([vault, id, 'loss']),
          contributionHash,
          weights,
        ])
      : take(tag + 'no_reward', 'book', 'record_no_reward', [id, contributionHash]);
    eq([txs.assess, txs.noReward], assessed ? [record.hash, null] : [null, record.hash]);
    nextIndex = record.index + 1;
    const recorded = record.get('Bill', id);
    eq(
      [recorded.contribution_hash, recorded.reward_pool, recorded.custom_weights],
      [contributionHash, rewardPoolStroops, assessed],
    );
    if (assessed) {
      assert(
        fraud &&
          !shadow &&
          !settled.policy_blocked &&
          ['AI_STOPPED', 'NEEDS_REVIEW'].includes(settlement.state),
      );
      assert.equal(record.receipt, rewardPoolStroops);
      assert.equal(recorded.loss, String(scale(s.withheldTruth.preventableLossUsd)));
      assert.equal(Number(recorded.claim_until), Number(recorded.review) + 3600);
    }
    assert.equal(state('Bill', id).paid, paidStroops);
    if (!offline && assessed) assert.equal(Number(recorded.review), record.closeTime + policy.veto_secs);
    const claims = [];
    for (const [i, g] of guardians.entries()) {
      const d = decisions.find((x) => x.id === g.id);
      const vote = state('Vote', id, g.account);
      const { weightBps, bountyStroops, shapleyNetUsd } = shares[i];
      assert.equal(vote?.contrib_weight ?? 0, weightBps);
      if (!d) {
        assert(!vote);
        continue;
      }
      eq([d.weightBps, d.bountyStroops, d.shapleyNetUsd], [weightBps, bountyStroops, shapleyNetUsd]);
      if (!weightBps) {
        assert.equal(d.claimTx, null);
        continue;
      }
      assert.equal(record.get('Vote', id, g.account).contrib_weight, weightBps);
      assert(vote.claimed && vote.counted_in_quorum && vote.decision === 1);
      claims.push(d.claimTx);
      expectedClaims.set('claim/' + id + '/' + g.id, { amount: bountyStroops, hash: d.claimTx });
    }
    eq(txs.claims, claims);
    if (!offline) {
      eq(await query('vault', 'order', u(id)), state('Bill', id));
      for (const g of guardians)
        eq(await query('vault', 'ballot', u(id), addr(g.account)), state('Vote', id, g.account) ?? null);
    }
  }
  for (const g of guardians) {
    const c = credentials[g.id];
    if (BigInt(c?.screening_owed ?? 0)) expectedClaims.set('screening/' + g.id, { amount: c.screening_owed });
    const final = state('Guardian', g.account) ?? null;
    eq(final, c ? { ...c, screening_owed: '0' } : null);
    eq(g.finalReputation, reputation(final, eligible(final)));
    if (!offline) eq(await query('vault', 'guardian', addr(g.account)), final);
  }
  assert.equal(m.claims.length, expectedClaims.size);
  for (const c of m.claims) {
    const { g, orderId, expected } = c;
    const who = accounts[g],
      screening = orderId === null;
    const tag = (screening ? 'screening' : 'claim/' + orderId) + '/' + g;
    const claim = expectedClaims.get(tag);
    assert.equal(claim?.amount, expected);
    if (!screening) assert.equal(claim.hash, c.hash);
    expectedClaims.delete(tag);
    const tx = take(tag, g, screening ? 'claim_screening' : 'claim', screening ? [who] : [orderId, who], [
      vault,
      who,
      expected,
    ]);
    eq([tx.hash, tx.receipt, tx.payerBefore, tx.payerAfter], [c.hash, expected, c.before, c.after]);
    assert.equal(BigInt(c.after) - BigInt(c.before), BigInt(expected) - BigInt(tx.fee));
    assert.equal(tx.index, nextIndex++);
    if (!screening) {
      assert(tx.get('Vote', orderId, who).claimed);
      const bill = tx.get('Bill', orderId);
      if (!offline) assert(tx.closeTime >= Number(bill.review) && tx.closeTime <= Number(bill.claim_until));
    }
  }
  assert.equal(calls.size, 0, 'Unaccounted transactions');
  assert.equal(expectedClaims.size, 0);
  assert.equal(nextIndex, transactions.length);
  const { totals, perGuardian } = summarize(m);
  eq(m.totals, totals);
  eq(
    guardians.map((g) => g.totals),
    perGuardian,
  );
  if (!offline) {
    eq(await query('vault', 'policy'), m.after.policy);
    for (const [g, who] of Object.entries({ ...accounts, vault }))
      assert.equal(await query('asset', 'balance', addr(who)), m.after.balances[g]);
  }
}

if (import.meta.main) {
  const {
    values: { offline = false },
  } = parseArgs({ options: { offline: { type: 'boolean' } } });
  function load(name) {
    const json = readFileSync(new URL('../site/nova-' + name + '.json', import.meta.url), 'utf8');
    assert(!/\bS[A-Z2-7]{55}\b/.test(json), 'Secret in ' + name);
    return JSON.parse(json);
  }
  const m = load('evidence');
  await verifyRun(m, load('archive'), offline);
  console.log(
    'Verified',
    m.transactions.length,
    'transactions and',
    m.scenarios.length,
    'NOVA scenarios',
    offline ? 'offline' : 'against Testnet RPC',
  );
}
