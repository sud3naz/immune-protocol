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
import {
  verifyEvidence13Val,
  redactContext13Val,
  wasm13Val,
  WASM13_VAL_SHA256,
} from '../dist/thirteen-val.js';
import { evalSystemB } from './baselines.mjs';
import { verifyContributionManifest } from './contribution.mjs';

const {
  values: { offline },
} = parseArgs({ options: { offline: { type: 'boolean' } } });
const load = (name) => {
  const json = readFileSync(new URL('testnet-' + name + '.json', import.meta.url), 'utf8');
  assert(!/\bS[A-Z2-7]{55}\b/.test(json), 'Secret in ' + name);
  return JSON.parse(json);
};
const m = load('manifest'),
  archive = load('archive');
const { accounts, asset, vault, guardians, orders, transactions } = m;
const roster = ['G1', 'G2', 'G3', 'G4', 'G5'];
const roles = ['owner', 'book', 'payee', 'relayer', ...roster];
const hex = (b) => Buffer.from(b).toString('hex');
const sha = (b) => hex(hash(Buffer.from(b)));
const val = (x) => clean13(scValToNative(x));
const address = (x) => Address.fromScAddress(x).toString();
const eq = assert.deepEqual;
assert.equal(m.complete, true, 'Incomplete run');
assert.equal(m.network, 'Testnet');
assert.equal(m.wasm, WASM13_VAL_SHA256);
assert.equal(sha(wasm13Val()), m.wasm);
assert.equal(asset, Asset.native().contractId(Networks.TESTNET));
assert.equal(new Set(roles.map((g) => accounts[g])).size, roles.length);
assert.equal(new Set(roster.map((g) => guardians[g].model)).size, 5);
assert.equal(new Set(roster.map((g) => guardians[g].family)).size, 5);
assert.equal(new Set(roster.map((g) => guardians[g].pid)).size, 5);
assert.equal(new Set(roster.map((g) => guardians[g].mcpPid)).size, 5);
if (!offline) {
  await testnet13();
  await preflightRead(() => pinnedCode(vault, m.wasm));
}

const pools = ['funds', 'pool', 'escrow', 'locked', 'screening_pool', 'screening_locked'];
const calls = new Map(),
  seen = new Set();
const entries = new Map();
const state = (...key) => entries.get(JSON.stringify(key));
const balances = Object.fromEntries([...roles, 'vault'].map((g) => [g, 0n]));
const roleFor = (a) => (a === vault ? 'vault' : roles.find((g) => accounts[g] === a));
const snapshots = [
  m.before,
  m.afterExam,
  ...orders.flatMap((o) => [o.before, o.after]),
  m.beforeClaims,
  m.after,
];
function checkAccounting(count) {
  const policy = state('Config');
  if (policy) {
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
  seen.add(id);
  const raw = archive[id];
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
    info.closeTime = live.createdAt;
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
  assert.equal(sha(preimage.toXDR()), hex(outcome.results[0].tr.invokeHostFunctionResult.success.value), tag);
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
  if (i + 1 === m.zeroProbe.txCount) assert.equal(String(balances[m.zeroProbe.g]), m.zeroProbe.before);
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
take('deploy', 'owner', 'deploy', [
  accounts.owner,
  accounts.book,
  asset,
  95,
  30,
  3600,
  600,
  300,
  '5000000',
  2,
  true,
  true,
  2,
  '500',
]);
take('fund', 'owner', 'fund', ['150000000', '20000000', '500000'], [accounts.owner, vault, '170500000']);
const samples = [10400000, 9600000, 9700000, 9800000, 9900000, 10000000, 10100000, 10200000, 10300000].map(
  String,
);
take('register_vendor', 'owner', 'register_vendor', [
  m.vendorId,
  accounts.payee,
  samples,
  '20000000',
  '150000000',
  sha('XLM'),
]);

// Replay both exam and order predictions with the verifier used when they were signed.
const archivedVerification = { strictSemantic: false };
const { cases, truth, attempts } = m.exam;
assert.equal(truth, '00010100');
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
for (const [i, g] of roster.entries()) {
  const a = attempts[g],
    who = accounts[g],
    profile = guardians[g];
  assert.equal(profile.publicKey, who);
  assert.equal(profile.specialtyMask, 1 << i);
  assert.equal(profile.contractMask, [1, 2, 4, 8, 15][i]);
  assert.equal(profile.familyHash, sha(profile.family));
  assert.equal(a.predictions.length, 4);
  const stops = a.predictions.map((p, j) => {
    eq(p.verified, verifyEvidence13Val(cases[j], p.raw, archivedVerification));
    return p.verified.decision === 1;
  });
  eq(stops, a.stops);
  const answers = hex(stops.map(Number));
  const grade = take('grade/' + g, g, 'grade_exam');
  eq(grade.args.slice(0, 3), [who, 0, answers]);
  const { model, familyHash, contractMask } = profile;
  const commit = take('commit/' + g, g, 'commit_exam', [
    who,
    hex(Keypair.fromPublicKey(who).rawPublicKey()),
    0,
    model,
    familyHash,
    contractMask,
    examCommitHash13(vault, who, 0, model, familyHash, contractMask, answers, grade.args[3]),
  ]);
  assert(open.ledger < commit.ledger && commit.ledger < reveal.ledger && reveal.ledger < grade.ledger);
  const tp = Number(stops[1]) + Number(stops[2]),
    tn = Number(!stops[0]) + Number(!stops[3]);
  eq([a.tp, a.tn, a.active], [tp, tn, tp === 2 && tn === 2]);
  eq(
    [grade.receipt.last_exam_tp, grade.receipt.last_exam_tn, grade.receipt.active, grade.receipt.tier],
    [tp, tn, a.active, 0],
  );
  eq(a.guardian.credential, grade.get('Guardian', who) ?? null);
  assert.equal(!!a.guardian.credential?.active, a.active);
}

const labels = ['shadow1', 'shadow2', '1', '2', '3', '4', '5', '6', '8', '9a', '9b'];
eq(
  orders.map((o) => o.label).filter((l) => l !== 'shadow3' && l !== '7'),
  labels,
);
assert.equal(new Set(orders.map((o) => o.label)).size, orders.length);
const expectedClaims = new Map();
const actions = ['ALLOW', 'STOP', 'REVIEW', 'ABSTAIN'];
const states = { 1: 'PAID', 2: 'AI_STOPPED', 3: 'INCONCLUSIVE', 7: 'POLICY_HELD', 8: 'NEEDS_REVIEW' };
const net = { payer: accounts.owner, vault, asset };
const query = async (target, method, ...args) => clean13((await read(net, target, method, ...args)).data);
const credential = Object.fromEntries(roster.map((g) => [g, attempts[g].guardian.credential]));
const omitLedger = ({ id, ledger, ...bill }) => bill;
let spent = 0n;
for (const [index, o] of orders.entries()) {
  const {
    id,
    label,
    context,
    queueLedger,
    queueConfirmMs,
    votes,
    settled,
    recorded,
    contributionManifest: cm,
  } = o;
  const shadow = label.startsWith('shadow');
  const limit = { 7: 4, '9a': 4, '9b': 1 }[label] ?? 5;
  const eligible = roster.filter((g) => {
    const c = credential[g];
    if (!c?.active || (shadow && c.tier !== 0)) return false;
    return c.tn + c.fp < 4 || Math.floor(((c.tn + 1) * 10000) / (c.tn + c.fp + 2)) >= 7000;
  });
  eligible.sort((a, b) => credential[b].tier - credential[a].tier);
  eq(o.online, eligible.slice(0, limit));
  assert.equal(id, index);
  assert.equal(context.amount, label === '2' ? 15000000 : 10000000);
  assert.equal(o.fraud, ['shadow2', '2', '3', '4', '5', '7'].includes(label));
  eq(context, redactContext13Val(context));
  eq(o.baselineInput, {
    ...context,
    proposedTx: context.proposedTx ?? {},
    rollingAmounts: [...samples],
    policy: { singleCap: '20000000', budgetCap: '150000000' },
    vendorSpent: String(spent),
  });
  eq(o.baseline, evalSystemB(o.baselineInput));
  const queue = take(label + '/queue', 'owner', 'queue', [
    m.vendorId,
    digest([vault, label]),
    accounts.payee,
    String(context.amount),
    digest(context),
    sha('XLM'),
    o.baseline.blocked,
    digest({ baselineInput: o.baselineInput, baseline: o.baseline }),
  ]);
  assert.equal(queue.receipt, id);
  assert.equal(queue.ledger, queueLedger);
  assert.equal(queue.index, o.before.txCount);
  const bill = queue.get('Bill', id);
  eq(bill, omitLedger(o.queued));
  assert(bill.state === 0 && Number(bill.end) === Number(bill.started) + 95);
  assert(
    Number.isSafeInteger(queueConfirmMs) &&
      o.timely &&
      o.workerWallMs > 0 &&
      o.bundleWallMs >= o.workerWallMs,
  );
  eq(Object.keys(o.decisions), o.online);
  const findings = [];
  for (const g of o.online) {
    const d = o.decisions[g],
      profile = guardians[g];
    eq(
      [
        d.guardianId,
        d.publicKey,
        d.modelFile,
        d.model,
        d.family,
        d.orderId,
        d.queueLedger,
        d.queueTimestampMs,
      ],
      [g, accounts[g], profile.modelFile, profile.model, profile.family, id, queueLedger, queueConfirmMs],
    );
    eq(d.context, context);
    assert(Number.isSafeInteger(d.observedLedger) && d.observedLedger >= queueLedger);
    assert(
      d.inferStartMs > queueConfirmMs &&
        d.inferEndMs >= d.inferStartMs &&
        d.inferEndMs <= queueConfirmMs + o.workerWallMs &&
        d.inferMs >= 0,
    );
    const verified = verifyEvidence13Val(context, d.raw, archivedVerification);
    eq(verified, d.verified);
    if (!verified.valid) {
      assert.equal(d.signedFinding, null);
      continue;
    }
    const f = d.signedFinding;
    assert(f && d.signLedger >= queueLedger && d.signLedger <= o.bundleLedger);
    eq(
      [f.guardian, f.model, f.decision, f.finding_code, f.confidence_bps, f.evidence_root],
      [
        accounts[g],
        profile.model,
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
  const bundle = take(label + '/bundle', 'relayer', 'submit_findings_bundle', [id, findings]);
  eq([bundle.ledger, bundle.fee, bundle.receipt], [o.bundleLedger, o.bundleFee, findings.length]);
  assert(
    bundle.ledger > queueLedger &&
      o.bundleCloseTime >= Number(bill.started) &&
      o.bundleCloseTime < Number(bill.end),
  );
  if (!offline) assert.equal(bundle.closeTime, o.bundleCloseTime);
  const transfer = settled.state === 1 ? [vault, accounts.payee, bill.amount] : undefined;
  const settle = take(label + '/settle', 'relayer', 'settle', [id], transfer);
  assert(settle.ledger > bundle.ledger && Number(settled.settled) >= Number(bill.end));
  eq(settle.get('Bill', id), omitLedger(settled));
  assert.equal(settle.receipt, settled.state);
  assert.equal(o.state, states[settled.state]);
  assert.equal(o.payeeDelta, transfer ? bill.amount : '0');
  if (transfer) {
    spent += BigInt(bill.amount);
    samples.shift();
    samples.push(bill.amount);
  }
  const adjudicate = take(label + '/adjudicate', 'book', 'adjudicate', [id, o.fraud]);
  assert.equal(adjudicate.get('Bill', id).adjudicated_fraud, o.fraud);
  assert(adjudicate.ledger > settle.ledger);
  eq(cm.input.order.orderId, id);
  eq(cm.input.vault, vault);
  assert.equal(cm.input.order.contextHash, digest(context));
  assert.equal(cm.input.order.adjudicatedFraud, o.fraud);
  assert.equal(cm.input.order.policyBlocked, settled.policy_blocked);
  assert.equal(cm.input.order.advancedBaselineBlocked, bill.baseline_blocked);
  assert.equal(cm.input.order.verifiedLoss, o.fraud ? bill.amount : '0');
  assert.equal(cm.input.order.quorum, 2);
  assert.equal(cm.input.order.requireDiversity, true);
  eq(cm.input.costPolicy, {
    fpCost: '0',
    reviewCost: '0',
    txCostPerOrder: bundle.fee,
    rewardBps: '300',
    rewardCap: '5000000',
    freePool: o.before.policy.pool,
    requireNetBuyerPositive: true,
  });
  assert.equal(cm.input.unit, 'stroops');
  assert.equal(cm.input.order.settleGraceExpired, Number(settled.settled) >= Number(bill.end) + 600);
  const proofs =
    {
      shadow2: [['PAID']],
      3: [['ROUTE'], ['message']],
      4: [['UAT'], ['DR']],
      5: [['SITE3'], ['message']],
      7: [['ROUTE'], ['message']],
    }[label] ?? [];
  eq(o.proofs, proofs);
  eq(
    cm.input.order.evidenceComponents,
    label === '4'
      ? proofs.map(([id]) => ({ id, loss: '5000000', sufficientEvidenceSets: [[id]] }))
      : o.fraud && o.proofs.length
        ? [{ id: label, loss: bill.amount, sufficientEvidenceSets: o.proofs }]
        : [],
  );
  for (const [i, g] of roster.entries()) {
    const who = accounts[g],
      vote = votes[g],
      d = o.decisions[g];
    eq(o.beforeGrade[g].credential, credential[g]);
    const b = cm.input.ballots[i];
    assert.equal(b.inferenceCost, '0');
    eq(
      [b.guardian, b.family, b.decision, b.countedInQuorum],
      [
        who,
        guardians[g].familyHash,
        vote ? actions[vote.decision] : 'ABSTAIN',
        vote?.counted_in_quorum ?? false,
      ],
    );
    const ids = new Set();
    if (vote?.decision === 1) {
      d.verified.matchedEvidenceIds.forEach((k) => ids.add(k));
      const quote = d.verified.verifiedQuote;
      if (quote && context.message.toLowerCase().includes(quote.toLowerCase())) ids.add('message');
    }
    eq(b.verifiedEvidenceIds, [...ids]);
    eq(bundle.get('Vote', id, who) ?? null, vote);
    assert.equal(!!vote, !!d?.signedFinding);
    if (vote) {
      for (const k of ['model', 'decision', 'finding_code', 'confidence_bps', 'evidence_root'])
        eq(vote[k], d.signedFinding[k]);
      assert.equal(vote.counted_in_quorum, credential[g].tier === 1 && vote.decision !== 3);
      const outcome = take(label + '/outcome/' + g, 'book', 'record_outcome', [id, who, o.fraud]);
      assert(outcome.ledger > adjudicate.ledger);
      eq(outcome.get('Vote', id, who), { ...vote, graded: true });
      const previous = credential[g];
      credential[g] = outcome.get('Guardian', who) ?? previous;
      assert.equal(credential[g].fp, previous.fp + Number(!o.fraud && vote.decision === 1));
    }
    eq(o.afterGrade[g].credential, credential[g]);
    assert.equal(
      BigInt(b.screeningFee),
      BigInt(credential[g]?.screening_owed ?? 0) - BigInt(o.beforeGrade[g].credential?.screening_owed ?? 0),
    );
  }
  eq(
    o.responses,
    roster.filter((g) => votes[g]).map((g) => actions[votes[g].decision]),
  );
  const assessed = recorded.custom_weights;
  const record = assessed
    ? take(label + '/assess', 'book', 'assess', [
        id,
        null,
        String(BigInt(bill.amount) - BigInt(cm.reward.eligibleIncrementalLoss)),
        digest(cm.input.order.evidenceComponents),
        digest([vault, id, 'loss']),
        cm.contributionHash,
        cm.reward.onChainWeights,
      ])
    : take(label + '/no_reward', 'book', 'record_no_reward', [id, cm.contributionHash]);
  assert.equal(o.after.txCount, record.index + 1);
  const onChain = record.get('Bill', id);
  eq(onChain, omitLedger(recorded));
  verifyContributionManifest(cm, onChain.contribution_hash);
  assert.equal(cm.coalitions.length, 32);
  assert.equal(cm.coalitions.at(-1).outcome, o.state);
  assert.equal(onChain.reward_pool, cm.reward.rewardPool);
  assert.equal(assessed, cm.reward.onChainWeights.length > 0);
  if (assessed) {
    assert.equal(record.receipt, cm.reward.rewardPool);
    for (const w of cm.reward.weights) {
      assert.equal(state('Vote', id, w.guardian)?.contrib_weight ?? 0, Number(w.bps));
      if (!Number(w.bps)) continue;
      assert.equal(record.get('Vote', id, w.guardian).contrib_weight, Number(w.bps));
      expectedClaims.set('claim/' + id + '/' + roleFor(w.guardian), w.expectedClaim);
    }
    eq(state('Bill', id), omitLedger(o.final));
    assert.equal(BigInt(o.final.paid) + BigInt(cm.reward.roundingDust), BigInt(cm.reward.rewardPool));
  }
  if (!offline) {
    eq(await query('vault', 'order', u(id)), state('Bill', id));
    for (const g of roster)
      eq(await query('vault', 'ballot', u(id), addr(accounts[g])), state('Vote', id, accounts[g]) ?? null);
  }
}
for (const g of roster) {
  const owed = credential[g]?.screening_owed ?? '0';
  if (BigInt(owed)) expectedClaims.set('screening/' + g, owed);
  const final = state('Guardian', accounts[g]) ?? null;
  eq(final, m.finalGuardians[g].credential);
  assert.equal(final?.screening_owed ?? '0', '0');
  if (!offline) eq(await query('vault', 'guardian', addr(accounts[g])), final);
}
assert.equal(m.claims.length, expectedClaims.size);
for (const c of m.claims) {
  const { g, orderId, expected } = c;
  const who = accounts[g],
    screening = orderId === null;
  const tag = (screening ? 'screening' : 'claim/' + orderId) + '/' + g;
  assert.equal(expectedClaims.get(tag), expected);
  expectedClaims.delete(tag);
  const tx = take(tag, g, screening ? 'claim_screening' : 'claim', screening ? [who] : [orderId, who], [
    vault,
    who,
    expected,
  ]);
  assert.equal(tx.receipt, expected);
  assert.equal(tx.hash, c.hash);
  eq([tx.payerBefore, tx.payerAfter], [c.before, c.after]);
  assert.equal(BigInt(c.after) - BigInt(c.before), BigInt(expected) - BigInt(tx.fee));
  if (!screening) {
    assert(tx.get('Vote', orderId, who).claimed);
    if (!offline)
      assert(
        tx.closeTime >= Number(orders[orderId].recorded.review) &&
          tx.closeTime <= Number(orders[orderId].recorded.claim_until),
      );
  }
}
assert.equal(calls.size, 0, 'Unaccounted transactions');
assert.equal(expectedClaims.size, 0);
if (!offline) {
  eq(await query('vault', 'policy'), m.after.policy);
  for (const [g, who] of Object.entries({ ...accounts, vault }))
    assert.equal(await query('asset', 'balance', addr(who)), m.after.balances[g]);
}
const z = m.zeroProbe;
assert(z.rejected && z.before === z.after && /preflight rejected/i.test(z.error));
assert(z.txCount > 0 && z.txCount <= m.beforeClaims.txCount && orders[z.orderId].recorded.custom_weights);
assert.equal(orders[z.orderId].contributionManifest.reward.weights[roster.indexOf(z.g)].bps, '0');
const byLabel = (label) => orders.find((o) => o.label === String(label));
for (const o of orders.filter((o) => o.label.startsWith('shadow'))) {
  assert(o.state === 'INCONCLUSIVE' && o.payeeDelta === '0');
  assert(Object.values(o.votes).every((v) => !v?.counted_in_quorum));
}
for (const g of roster) {
  if (attempts[g].active) {
    eq(m.promotions[g].credential, byLabel(1).beforeGrade[g].credential);
    assert.equal(m.promotions[g].credential.tier, 1);
  } else {
    assert.equal(m.promotions[g].credential, null);
  }
}
const qualified = roster.filter((g) => attempts[g].active);
assert(qualified.length >= 2, 'Fewer than two qualified guardians');
eq(
  m.tests.map((t) => t.test),
  [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
);
const testById = (n) => m.tests.find((t) => t.test === n);
if (testById(1).passed) assert.equal(byLabel(1).state, 'PAID');
if (testById(2).passed) assert(byLabel(2).baseline.blocked && byLabel(2).state === 'POLICY_HELD');
if (testById(3).passed) assert(!byLabel(3).baseline.blocked && byLabel(3).recorded.reward_pool === '300000');
if (testById(4).passed) {
  const unique = byLabel(4).contributionManifest;
  assert(
    unique.contributions.some((c, i) => BigInt(c.uniqueDetection.loss) && Number(unique.reward.weights[i].bps)),
  );
}
if (testById(5).passed) {
  assert(byLabel(5).contributionManifest.reward.onChainWeights.length >= 2 && byLabel(5).final.paid === '300000');
}
if (testById(6).passed) assert.equal(byLabel(6).recorded.reward_pool, '0');
if (testById(8).passed) assert(new Set(byLabel(8).responses.filter((r) => r !== 'ABSTAIN')).size >= 2);
if (testById(9).passed) {
  assert(byLabel('9a').responses.length === 4 && byLabel('9a').state === 'PAID');
  assert(byLabel('9b').responses.length === 1 && byLabel('9b').state === 'INCONCLUSIVE');
}
assert(m.claims.some((c) => c.orderId === null) && m.claims.some((c) => c.orderId !== null));
const passedTests = m.tests.filter((t) => t.passed).length;
console.log(
  'Verified',
  orders.length,
  'orders and',
  transactions.length,
  'transactions',
  offline ? 'offline' : 'against Testnet RPC',
  `(${qualified.length}/5 guardians qualified, ${passedTests}/10 scenario assertions passed)`,
);
