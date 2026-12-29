// From live/: node nova/nova-runner.mjs --confirm
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import {
  Address,
  Asset,
  Contract,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  nativeToScVal as v,
  xdr,
} from '@stellar/stellar-sdk';
import { addr, preflightRead, read, server } from '../dist/core.js';
import { pinnedCode, u } from '../dist/seven.js';
import { clean13, epochAnswerHash13, findingScVal13, testnet13 } from '../dist/thirteen.js';
import {
  adjudicate13Nova,
  ballot13Nova,
  assess13Nova,
  contextHash13Nova as digest,
  guardian13Nova,
  order13Nova,
  queueOrder13Nova,
  recordNoReward13Nova,
  recordOutcome13Nova,
  settleOrder13Nova,
  submit13Nova,
  wasm13Nova,
  WASM13_NOVA_SHA256,
} from '../dist/thirteen-nova.js';
import {
  NOVA_VENDORS,
  NOVA_EXAM_CASES,
  NOVA_SHADOW_CASES,
  NOVA_SCENARIOS,
  simulatedUsdToStroops as scale,
} from './scenarios.mjs';
import {
  policy,
  treasury,
  profiles,
  currencyHash,
  truth,
  pools,
  states,
  samples,
  orderContext,
  baselineFor,
  describe,
  decisionFields,
  economics,
  reputation,
  shadowResult,
  summarize,
  verifyRun,
} from './nova-audit.mjs';

const { values } = parseArgs({ options: { confirm: { type: 'boolean' } } });
if (!values.confirm) {
  console.log('No transactions sent. Pass --confirm to create and fund fresh Stellar Testnet accounts.');
  process.exit(0);
}
const roster = profiles.map((g) => g.id);
const roles = ['owner', 'book', 'payee', 'relayer', ...roster];
const modelPath = (g) => join(homedir(), '.cache/immune13', g.modelFile);
const bytes = (hex) => v(Buffer.from(hex, 'hex'));
const money = (n) => v(BigInt(n), { type: 'i128' });
const asset = Asset.native().contractId(Networks.TESTNET);
const accounts = {},
  keys = {},
  workers = {},
  archive = {};
const manifest = {
  version: 'v13-nova',
  network: 'Testnet',
  generatedAt: null,
  simulatedTreasury: treasury,
  wasm: WASM13_NOVA_SHA256,
  asset,
  constructor: policy,
  accounts,
  guardians: [],
  scenarios: [],
  shadowOrders: [],
  claims: [],
  transactions: [],
  complete: false,
};
const file = (name) => new URL('../site/nova-' + name + '.json', import.meta.url);
function save() {
  manifest.generatedAt = new Date().toISOString();
  for (const [name, data] of [
    ['archive', archive],
    ['evidence', manifest],
  ]) {
    const json = JSON.stringify(data, null, 2);
    if (/\bS[A-Z2-7]{55}\b/.test(json)) throw Error('Refusing to persist secret material');
    writeFileSync(file(name), json + '\n');
  }
}
function remember(tag, tx) {
  const {
    archive: [envelopeXdr, resultXdr, resultMetaXdr],
    ...info
  } = tx;
  assert(!archive[tx.hash]);
  archive[tx.hash] = { envelopeXdr, resultXdr, resultMetaXdr };
  manifest.transactions.push({ tag, ...info, archiveHash: digest(archive[tx.hash]) });
  return info;
}
async function confirmed(hash) {
  for (let i = 0; i < 40; i++) {
    const result = await rpcRetry(() => preflightRead(() => server.getTransaction(hash)));
    if (result.status === 'SUCCESS') return result;
    if (result.status !== 'NOT_FOUND') throw Error('Failed Testnet transaction ' + hash);
    await sleep(1000);
  }
  throw Error('Unavailable Testnet transaction ' + hash);
}
async function friendbot(role) {
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch('https://friendbot.stellar.org/?addr=' + accounts[role], {
        redirect: 'error',
        signal: AbortSignal.timeout(45000),
      });
    } catch (err) {
      if (attempt < 4) {
        await sleep(3000 * (attempt + 1));
        continue;
      }
      throw err;
    }
    if (!res.ok) {
      if (attempt < 4 && (res.status === 429 || res.status >= 500)) {
        await sleep(3000 * (attempt + 1));
        continue;
      }
      throw Error('Friendbot HTTP ' + res.status);
    }
    const response = await res.json();
    const hash =
      response.hash ??
      TransactionBuilder.fromXDR(response.envelope_xdr, Networks.TESTNET).hash().toString('hex');
    const t = await confirmed(hash);
    const raw = [t.envelopeXdr, t.resultXdr, t.resultMetaXdr].map((x) => x.toXdr('base64'));
    const env = TransactionBuilder.fromXDR(raw[0], Networks.TESTNET);
    remember('friendbot/' + role, {
      hash,
      account: (env.innerTransaction ?? env).source,
      ledger: t.ledger,
      feeSource: env.feeSource ?? env.source,
      fee: String(t.resultXdr.feeCharged),
      explorer: 'https://stellar.expert/explorer/testnet/tx/' + hash,
      archive: raw,
    });
    return;
  }
}
function spawnGuardian(config) {
  const child = fork(new URL('./nova-worker.mjs', import.meta.url), [], {
    cwd: config.homeDir,
    execArgv: [],
    env: {
      PATH: process.env.PATH,
      HOME: config.homeDir,
      GUARDIAN_CONFIG: JSON.stringify(config),
      ...(process.env.IMMUNE_TESTNET_RPC ? { IMMUNE_TESTNET_RPC: process.env.IMMUNE_TESTNET_RPC } : {}),
    },
  });
  let pending;
  function finish(message) {
    if (!pending) return;
    if (message.released) return pending.release();
    const { resolve, reject, timer } = pending;
    pending.release();
    pending = null;
    clearTimeout(timer);
    if (message.error) reject(Error(config.guardianId + ': ' + message.error));
    else resolve(message.result);
  }
  child.on('message', finish);
  child.on('error', (e) => finish({ error: e.message }));
  child.on('exit', (code) => finish({ error: 'worker exited ' + code }));
  function request(command, args = {}, release = () => {}) {
    return new Promise((resolve, reject) => {
      assert(child.connected && !pending, 'Guardian unavailable or busy');
      const timer = setTimeout(
        () => {
          finish({ error: 'timeout ' + command });
          child.kill();
        },
        command === 'shutdown' ? 10000 : 300000,
      );
      pending = { resolve, reject, timer, release };
      child.send({ command, args });
    });
  }
  return {
    request,
    async close() {
      try {
        if (child.connected) await request('shutdown');
      } catch {
        child.kill();
      }
    },
  };
}
let vault, root;
function signer(role) {
  process.env.IMMUNE_V13_NOVA_KEY = keys[role];
}
async function send(tag, op, limit) {
  const owner = Keypair.fromSecret(readFileSync(keys.owner, 'utf8'));
  return remember(tag, await submit13Nova(owner, op, limit)).receipt;
}
async function rpcRetry(fn, retries = 6) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const msg = err?.message || String(err);
      const transient = /timeout|timed out|fetch failed|ETIMEDOUT|ECONNRESET|EAI_AGAIN|429|502|503|504/i.test(msg);
      if (transient && attempt < retries) {
        await sleep(2500 * (attempt + 1));
        continue;
      }
      throw err;
    }
  }
}
const invoke = (method, ...args) => send(method, new Contract(vault).call(method, ...args));
const net = () => ({ payer: accounts.owner, vault, asset });
const query = async (method, ...args) => clean13((await rpcRetry(() => read(net(), 'vault', method, ...args))).data);
const balance = async (address) => String((await rpcRetry(() => read(net(), 'asset', 'balance', addr(address)))).data);
const mapRoster = async (fn) =>
  Object.fromEntries(await Promise.all(roster.map(async (g) => [g, await fn(g)])));
const credentials = () => mapRoster((g) => rpcRetry(() => guardian13Nova(accounts[g])));
async function snapshot() {
  const addresses = { ...accounts, vault };
  const balances = Object.fromEntries(
    await Promise.all(Object.entries(addresses).map(async ([g, address]) => [g, await balance(address)])),
  );
  const policy = await query('policy');
  assert.equal(
    pools.reduce((n, k) => n + BigInt(policy[k]), 0n),
    BigInt(balances.vault),
  );
  return { balances, policy, txCount: manifest.transactions.length };
}
const latest = async () => Number((await rpcRetry(() => preflightRead(() => server.getLatestLedger()))).closeTime);
async function waitUntil(time) {
  while ((await latest()) < Number(time)) await sleep(3000);
}
async function deploy() {
  const wasm = wasm13Nova();
  for (const g of profiles) assert(existsSync(modelPath(g)), 'Missing ' + g.modelFile);
  await testnet13();
  process.env.IMMUNE_ALLOW_V13_NOVA = '1';
  root = mkdtempSync('/tmp/immune-nova-keys-');
  console.log('Private Testnet identities and journals in', root);
  for (const role of roles) {
    const home = join(root, roster.includes(role) ? 'guardian-0' + role[1] : role);
    mkdirSync(home, { mode: 0o700 });
    const key = Keypair.random();
    accounts[role] = key.publicKey();
    keys[role] = join(home, 'participant.key');
    writeFileSync(keys[role], key.secret(), { flag: 'wx', mode: 0o600 });
    await friendbot(role);
  }
  const upload = await send('upload', Operation.uploadContractWasm({ wasm }), 100000000);
  assert.equal(upload, manifest.wasm);
  vault = await send(
    'deploy',
    Operation.createCustomContract({
      address: new Address(accounts.owner),
      wasmHash: Buffer.from(upload, 'hex'),
      constructorArgs: [
        addr(accounts.owner),
        addr(accounts.book),
        addr(asset),
        u(120),
        u(30),
        u(3600),
        u(600),
        u(300),
        money(20_000_000),
        u(2),
        v(true),
        v(true),
        u(2),
        money(1_000),
      ],
    }),
    2000000,
  );
  manifest.vault = process.env.IMMUNE_V13_NOVA_VAULT = vault;
  await preflightRead(() => pinnedCode(vault, upload));
  manifest.before = await snapshot();
  await invoke('fund', money(100_000_000), money(20_000_000), money(1_000_000));
  for (const vendor of Object.values(NOVA_VENDORS)) {
    await send(
      'vendor/' + vendor.id,
      new Contract(vault).call(
        'register_vendor',
        bytes(digest(['vendor', vendor.id])),
        addr(accounts.payee),
        xdr.ScVal.scvVec(samples(vendor).map(money)),
        money(scale(vendor.policy.singleCap)),
        money(scale(vendor.policy.budgetCap)),
        bytes(currencyHash),
      ),
    );
  }
  for (const { id, name, family, focus, specialtyMask, modelFile } of profiles) {
    const homeDir = join(root, 'guardian-0' + id[1]);
    workers[id] = spawnGuardian({
      guardianId: id,
      homeDir,
      keyPath: keys[id],
      vault,
      publicKey: accounts[id],
      journalPath: join(homeDir, 'decisions.jsonl'),
      modelFile: modelPath({ modelFile }),
      family,
      specialtyMask,
      rolePrompt: name + '. ' + focus,
    });
  }
  for (const { id, name, family, specialtyMask, modelFile } of profiles) {
    const { model, pid, mcpPid } = await workers[id].request('init_mcp');
    manifest.guardians.push({
      id,
      name,
      family,
      modelFile,
      modelSha256: model,
      specialtyMask,
      account: accounts[id],
      pid,
      mcpPid,
    });
  }
  assert.equal(new Set(manifest.guardians.map((g) => g.modelSha256)).size, 5);
  save();
}

async function exam() {
  const cases = NOVA_EXAM_CASES.map((c) => c.context);
  const salt = randomBytes(32).toString('hex');
  const epochId = await invoke(
    'open_epoch',
    bytes(digest(cases)),
    bytes(epochAnswerHash13(vault, 0, truth, salt)),
    u(4),
    u(2),
    u(2),
    u(1200),
  );
  assert.equal(epochId, 0);
  for (const g of manifest.guardians) {
    const { predictions, commitReceipt } = await workers[g.id].request('take_exam', { epochId, cases });
    g.exam = { predictions, commitTx: remember('commit/' + g.id, commitReceipt).hash };
    save();
  }
  await invoke('reveal_epoch', addr(accounts.owner), u(epochId), bytes(truth), bytes(salt));
  for (const g of manifest.guardians) {
    const { gradeReceipt, tp, tn, active } = await workers[g.id].request('grade_exam', { epochId });
    Object.assign(g.exam, {
      tp,
      tn,
      admitted: active,
      gradeTx: remember('grade/' + g.id, gradeReceipt).hash,
    });
    console.log(g.id, 'exam TP', tp, 'TN', tn, 'admitted', active);
  }
  manifest.afterExam = await snapshot();
  save();
}

// Five new ballot entries can exceed the SDK convenience wrapper's 500k fee limit.
// Keep a separate bounded allowance for this relayer operation only.
async function relay(id, findings) {
  assert(findings.length > 0 && findings.length <= roster.length);
  await preflightRead(() => pinnedCode(vault, manifest.wasm));
  const relayer = Keypair.fromSecret(readFileSync(keys.relayer, 'utf8'));
  const op = new Contract(vault).call(
    'submit_findings_bundle',
    u(id),
    xdr.ScVal.scvVec(findings.map(findingScVal13)),
  );
  return submit13Nova(relayer, op, 1000000);
}

// Single permit for Metal. Signing RPCs can overlap the next inference.
async function evaluate(online, args) {
  let permit = Promise.resolve();
  const jobs = online.map((g) => {
    const previous = permit;
    const { promise, resolve } = Promise.withResolvers();
    permit = promise;
    return previous.then(() => workers[g.id].request('evaluate_and_sign', args, resolve)).finally(resolve);
  });
  return Promise.all(jobs);
}

async function runOrder(s, shadow) {
  const before = await credentials();
  const online = manifest.guardians.filter(
    (g) => before[g.id].eligible && before[g.id].credential.tier === (shadow ? 0 : 1),
  );
  assert(online.length, 'No eligible Guardians for ' + s.id);
  const context = orderContext(s),
    deterministicB = baselineFor(s, shadow);
  const payeeBefore = BigInt(await balance(accounts.payee));
  const tag = s.id + '/';
  signer('owner');
  const queue = await queueOrder13Nova({
    vendorId: context.vendorToken,
    reference: digest([vault, s.modelVisible.reference]),
    payee: accounts.payee,
    amount: context.amount,
    contextHash: digest(context),
    currencyHash,
    baselineBlocked: deterministicB.blocked,
    baselineHash: deterministicB.hash,
  });
  const queueConfirmMs = Date.now(),
    orderId = queue.receipt;
  const txs = {
    queue: remember(tag + 'queue', queue).hash,
    bundle: null,
    settle: null,
    adjudicate: null,
    assess: null,
    noReward: null,
    claims: [],
  };
  const timing = {
    queueLedger: queue.ledger,
    queueConfirmMs,
    bundleLedger: null,
    workerWallMs: null,
    bundleWallMs: null,
    timely: false,
  };
  const o = { ...describe(s), orderId, deterministicB, timing, guardianDecisions: [], txs };
  (shadow ? manifest.shadowOrders : manifest.scenarios).push(o);
  console.log(
    'Queued',
    s.id,
    'ledger',
    queue.ledger,
    online.map((g) => g.id),
  );
  const [results, bill] = await Promise.all([
    evaluate(online, { orderId, queueLedger: queue.ledger, queueTimestampMs: queueConfirmMs, context }),
    rpcRetry(() => order13Nova(orderId)),
  ]);
  timing.workerWallMs = Date.now() - queueConfirmMs;
  for (const [i, p] of results.entries()) {
    const { id, family } = online[i];
    const { raw, verified, inferMs, inferStartMs, inferEndMs, observedLedger, signLedger, signedFinding } = p;
    assert(inferStartMs > queueConfirmMs && observedLedger >= queue.ledger);
    o.guardianDecisions.push({
      id,
      family,
      ...decisionFields(raw, verified),
      raw,
      verified,
      inferMs,
      inferStartMs,
      inferEndMs,
      postQueueMs: inferStartMs - queueConfirmMs,
      observedLedger,
      signLedger: signLedger ?? null,
      signedFinding,
      claimTx: null,
    });
  }
  const findings = results.map((p) => p.signedFinding).filter(Boolean);
  if (findings.length) {
    assert((await latest()) < Number(bill.end), 'Voting deadline exceeded');
    const bundle = remember(tag + 'bundle', await relay(orderId, findings));
    txs.bundle = bundle.hash;
    timing.bundleLedger = bundle.ledger;
    timing.bundleWallMs = Date.now() - queueConfirmMs;
    timing.bundleCloseTime = Number((await confirmed(bundle.hash)).createdAt);
    assert.equal(bundle.receipt, findings.length);
    assert(bundle.ledger > queue.ledger && timing.bundleCloseTime < Number(bill.end));
    timing.timely = true;
  }
  save();
  await waitUntil(bill.end);
  signer('relayer');
  const settle = remember(tag + 'settle', await settleOrder13Nova(orderId));
  txs.settle = settle.hash;
  const state = states[settle.receipt],
    adjudicatedFraud = s.withheldTruth.risky;
  const payeeTransferStroops = String(BigInt(await balance(accounts.payee)) - payeeBefore);
  assert.equal(payeeTransferStroops, state === 'PAID' ? o.testnetAmountStroops : '0');
  if (shadow) assert.equal(state, 'INCONCLUSIVE');
  signer('book');
  txs.adjudicate = remember(tag + 'adjudicate', await adjudicate13Nova(orderId, adjudicatedFraud)).hash;
  o.settlement = { state, payeeTransferStroops, adjudicatedFraud };
  for (const d of o.guardianDecisions) {
    const who = accounts[d.id];
    const { data: vote } = await rpcRetry(() => ballot13Nova(orderId, who));
    assert.equal(!!vote, !!d.signedFinding);
    d.countedInQuorum = vote?.counted_in_quorum ?? false;
    assert.equal(d.countedInQuorum, !!vote && !shadow);
    if (vote) remember(tag + 'outcome/' + d.id, await recordOutcome13Nova(orderId, who, adjudicatedFraud));
  }
  const { financials, shares, deductions, evidence, contribution } = economics(
    s,
    deterministicB,
    manifest.guardians,
    o.guardianDecisions,
  );
  assert.equal(financials.outcome, state);
  Object.assign(o, { financials, contribution: { ...contribution, paidStroops: '0' } });
  for (const d of o.guardianDecisions) {
    const share = shares[roster.indexOf(d.id)];
    Object.assign(d, { ...share, bountyStroops: '0' });
  }
  const { weights, contributionHash } = contribution;
  if (weights.length) {
    assert(!shadow && adjudicatedFraud && ['AI_STOPPED', 'NEEDS_REVIEW'].includes(state));
    txs.assess = remember(
      tag + 'assess',
      await assess13Nova(orderId, {
        deductions,
        evidence,
        lossId: digest([vault, orderId, 'loss']),
        contributionHash,
        weights,
      }),
    ).hash;
  } else
    txs.noReward = remember(tag + 'no_reward', await recordNoReward13Nova(orderId, contributionHash)).hash;
  const recorded = await rpcRetry(() => order13Nova(orderId));
  assert.equal(recorded.contribution_hash, contributionHash);
  assert.equal(recorded.reward_pool, contribution.rewardPoolStroops);
  assert.equal(recorded.adjudicated_fraud, adjudicatedFraud);
  console.log(
    s.id,
    state,
    'worker ms',
    timing.workerWallMs,
    'bundle ms',
    timing.bundleWallMs,
    'reward',
    recorded.reward_pool,
  );
  save();
}

async function claim(g, orderId, expected) {
  const before = await balance(accounts[g]);
  const receipt = await workers[g].request('claim_all', { orderId });
  const tx = remember((orderId === null ? 'screening' : 'claim/' + orderId) + '/' + g, receipt);
  const after = await balance(accounts[g]);
  manifest.claims.push({ g, orderId, expected, before, after, hash: tx.hash });
  assert.equal(tx.receipt, expected);
  assert.equal(BigInt(after) - BigInt(before), BigInt(expected) - BigInt(tx.fee));
  return tx.hash;
}
async function distribute() {
  for (const o of manifest.scenarios) {
    if (!o.txs.assess) continue;
    const bill = await rpcRetry(() => order13Nova(o.orderId));
    await waitUntil(bill.review);
    let paid = 0n;
    for (const d of o.guardianDecisions) {
      if (!d.weightBps) continue;
      const amount = (BigInt(bill.reward_pool) * BigInt(d.weightBps)) / 10000n;
      d.claimTx = await claim(d.id, o.orderId, String(amount));
      d.bountyStroops = String(amount);
      o.txs.claims.push(d.claimTx);
      paid += amount;
      o.contribution.paidStroops = String(paid);
      save();
    }
    assert.equal((await rpcRetry(() => order13Nova(o.orderId))).paid, String(paid));
  }
  const current = await credentials();
  for (const g of roster) {
    const owed = current[g].credential?.screening_owed ?? '0';
    if (BigInt(owed)) await claim(g, null, owed);
  }
  const final = await credentials();
  manifest.after = await snapshot();
  const { totals, perGuardian } = summarize(manifest);
  manifest.totals = totals;
  for (const [i, g] of manifest.guardians.entries()) {
    const { credential, eligible } = final[g.id];
    assert.equal(credential?.screening_owed ?? '0', '0');
    g.finalReputation = reputation(credential, eligible);
    g.totals = perGuardian[i];
  }
}

try {
  await deploy();
  await exam();
  for (const s of NOVA_SHADOW_CASES) await runOrder(s, true);
  const cohort = await credentials();
  for (const g of manifest.guardians) {
    g.shadow = shadowResult(cohort[g.id].credential);
    assert.equal(g.shadow.promoted, g.shadow.correct === 2);
    console.log(g.id, 'shadow', g.shadow);
  }
  for (const s of NOVA_SCENARIOS) await runOrder(s, false);
  await distribute();
  await verifyRun({ ...manifest, complete: true }, archive, true);
  manifest.complete = true;
  console.table(manifest.totals);
} catch (error) {
  console.error(String(error.stack ?? error).replace(/S[A-Z2-7]{55}/g, '[redacted]'));
  process.exitCode = 1;
} finally {
  await Promise.all(Object.values(workers).map((w) => w.close()));
  if (manifest.transactions.length) save();
}
