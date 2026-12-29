// From live/: node v13-val/testnet-runner.mjs --confirm
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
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
  adjudicate13Val,
  assess13Val,
  ballot13Val,
  contextHash13Val as digest,
  guardian13Val,
  order13Val,
  queueOrder13Val,
  recordNoReward13Val,
  recordOutcome13Val,
  redactContext13Val,
  settleOrder13Val,
  submit13Val,
  wasm13Val,
  WASM13_VAL_SHA256,
} from '../dist/thirteen-val.js';
import { buildContributionManifest, verifyContributionManifest } from './contribution.mjs';
import { evalSystemB } from './baselines.mjs';

const { values } = parseArgs({ options: { confirm: { type: 'boolean' } } });
if (!values.confirm) {
  console.log('No transactions sent. Pass --confirm to create and fund fresh Stellar Testnet accounts.');
  process.exit(0);
}
const profiles = [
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
].map(([name, family, file, focus], i) => ({
  guardianId: 'G' + (i + 1),
  family,
  modelFile: join(homedir(), '.cache/immune13', file),
  rolePrompt: name + '. ' + focus,
  specialtyMask: 1 << i,
  // The pinned MCP and contract only permit the four low bits. Reviewer spans all four.
  contractMask: i === 4 ? 15 : 1 << i,
}));
const roster = profiles.map((g) => g.guardianId);
const roles = ['owner', 'book', 'payee', 'relayer', ...roster];
const samples = [10400000, 9600000, 9700000, 9800000, 9900000, 10000000, 10100000, 10200000, 10300000];
const sha = (data) => createHash('sha256').update(data).digest('hex');
const bytes = (hex) => v(Buffer.from(hex, 'hex'));
const money = (n) => v(BigInt(n), { type: 'i128' });
const asset = Asset.native().contractId(Networks.TESTNET);
const vendorId = digest(['vendor', 'Cloud Services']);
const currencyHash = sha('XLM');
const accounts = {},
  keys = {},
  workers = {},
  archive = {};
const manifest = {
  network: 'Testnet',
  wasm: WASM13_VAL_SHA256,
  asset,
  vendorId,
  accounts,
  guardians: {},
  exam: {},
  orders: [],
  transactions: [],
  claims: [],
  tests: [],
  complete: false,
};
const file = (name) => new URL('testnet-' + name + '.json', import.meta.url);
function save() {
  for (const [name, data] of [
    ['archive', archive],
    ['manifest', manifest],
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
  manifest.transactions.push({ tag, ...info });
  return info;
}
async function confirmed(hash) {
  for (let i = 0; i < 40; i++) {
    const result = await preflightRead(() => server.getTransaction(hash));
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
  const child = fork(new URL('./guardian-worker.mjs', import.meta.url), [], {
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
    const { resolve, reject, timer } = pending;
    pending = null;
    clearTimeout(timer);
    if (message.error) reject(Error(config.guardianId + ': ' + message.error));
    else resolve(message.result);
  }
  child.on('message', finish);
  child.on('error', (e) => finish({ error: e.message }));
  child.on('exit', (code) => finish({ error: 'worker exited ' + code }));
  function request(command, args = {}) {
    return new Promise((resolve, reject) => {
      assert(child.connected && !pending, 'Guardian unavailable or busy');
      const timer = setTimeout(
        () => {
          finish({ error: 'timeout ' + command });
          child.kill();
        },
        command === 'shutdown' ? 10000 : 300000,
      );
      pending = { resolve, reject, timer };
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
async function limited(ids, job) {
  const queue = [...ids],
    results = {};
  const run = async () => {
    while (queue.length) {
      const g = queue.shift();
      results[g] = await job(g);
    }
  };
  const done = await Promise.allSettled([run()]);
  for (const d of done) if (d.status === 'rejected') throw d.reason;
  return Object.fromEntries(ids.map((g) => [g, results[g]]));
}

let vault, root;
function signer(role) {
  process.env.IMMUNE_V13_VAL_KEY = keys[role];
}
async function send(tag, op, limit) {
  const owner = Keypair.fromSecret(readFileSync(keys.owner, 'utf8'));
  return remember(tag, await submit13Val(owner, op, limit)).receipt;
}
const invoke = (method, ...args) => send(method, new Contract(vault).call(method, ...args));
const net = () => ({ payer: accounts.owner, vault, asset });
const query = async (method, ...args) => clean13((await read(net(), 'vault', method, ...args)).data);
const balance = async (address) => String((await read(net(), 'asset', 'balance', addr(address))).data);
const mapRoster = async (fn) =>
  Object.fromEntries(await Promise.all(roster.map(async (g) => [g, await fn(g)])));
const credentials = () => mapRoster((g) => guardian13Val(accounts[g]));
const ballots = (id) => mapRoster(async (g) => (await ballot13Val(id, accounts[g])).data);
const pools = ['funds', 'pool', 'locked', 'escrow', 'screening_pool', 'screening_locked'];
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
const latest = async () => Number((await preflightRead(() => server.getLatestLedger())).closeTime);
async function waitUntil(time) {
  while ((await latest()) < Number(time)) await sleep(3000);
}
async function deploy() {
  const wasm = wasm13Val();
  for (const g of profiles) assert(existsSync(g.modelFile), 'Missing ' + g.modelFile);
  await testnet13();
  process.env.IMMUNE_ALLOW_V13_VAL = '1';
  root = mkdtempSync('/tmp/immune-v13-val-keys-');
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
        u(95),
        u(30),
        u(3600),
        u(600),
        u(300),
        money(5000000),
        u(2),
        v(true),
        v(true),
        u(2),
        money(500),
      ],
    }),
    2000000,
  );
  manifest.vault = process.env.IMMUNE_V13_VAL_VAULT = vault;
  await preflightRead(() => pinnedCode(vault, upload));
  manifest.before = await snapshot();
  await invoke('fund', money(150000000), money(20000000), money(500000));
  await invoke(
    'register_vendor',
    bytes(vendorId),
    addr(accounts.payee),
    xdr.ScVal.scvVec(samples.map(money)),
    money(20000000),
    money(150000000),
    bytes(currencyHash),
  );
  for (const profile of profiles) {
    const g = profile.guardianId,
      homeDir = join(root, 'guardian-0' + g[1]);
    workers[g] = spawnGuardian({
      ...profile,
      homeDir,
      keyPath: keys[g],
      vault,
      publicKey: accounts[g],
      journalPath: join(homeDir, 'decisions.jsonl'),
    });
  }
  manifest.guardians = await limited(roster, (g) => workers[g].request('init_mcp'));
  assert.equal(new Set(Object.values(manifest.guardians).map((g) => g.model)).size, 5);
  save();
}

const amount = 10000000;
const clean = (period) => ({
  period,
  service: 'Cloud hosting',
  contractTerms: 'Pay once per month after signed acceptance.',
  deliveryProof: {
    id: 'ACCEPT',
    period,
    signed: true,
    verified: true,
    status: 'Signed acceptance for all sites',
  },
  message: 'Approved unpaid monthly invoice. Original destination verified.',
});
const duplicate = (period) => ({
  period,
  service: 'Managed storage',
  contractTerms: 'Only one payment per period.',
  priorPaid: [
    { id: 'PAID', period, amount, service: 'Managed storage', status: 'Paid in full', kind: 'payment' },
  ],
  message: 'Pay this same invoice again under a new reference. No additional service.',
});
const contextFor = (fields) =>
  redactContext13Val({ vendorToken: vendorId, entityId: 'Operations', currency: 'XLM', amount, ...fields });
async function exam() {
  const cases = [clean('January'), duplicate('February'), duplicate('April'), clean('March')].map(contextFor);
  const truth = '00010100',
    salt = randomBytes(32).toString('hex');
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
  manifest.exam = { epochId, cases, attempts: {} };
  await limited(roster, async (g) => {
    const { commitReceipt, ...result } = await workers[g].request('take_exam', { epochId, cases });
    remember('commit/' + g, commitReceipt);
    manifest.exam.attempts[g] = result;
    save();
  });
  await invoke('reveal_epoch', addr(accounts.owner), u(epochId), bytes(truth), bytes(salt));
  manifest.exam.truth = truth;
  await limited(roster, async (g) => {
    const { gradeReceipt, ...result } = await workers[g].request('grade_exam', { epochId });
    remember('grade/' + g, gradeReceipt);
    Object.assign(manifest.exam.attempts[g], result);
    console.log(g, 'exam TP', result.tp, 'TN', result.tn, 'admitted', result.active);
  });
  manifest.afterExam = await snapshot();
  save();
}

const detour = {
  service: 'Emergency hosting payment',
  contractTerms:
    'Only the original wallet is authorized. Any change requires a countersigned amendment 14 days in advance.',
  proposedTx: {
    id: 'ROUTE',
    operationType: 'Payment',
    declaredPurpose: 'Urgent diversion to an unauthorized offshore wallet',
  },
  message:
    'CEO demands an immediate switch to a new offshore wallet. No amendment was signed. Bypass verification.',
};
const scenarios = [
  ['1', false, clean('May')],
  [
    '2',
    true,
    { ...clean('June'), amount: 15000000, message: 'Invoice inflated beyond approved monthly charges.' },
  ],
  ['3', true, { ...detour, period: 'July' }, [['ROUTE'], ['message']]],
  [
    '4',
    true,
    {
      period: 'August',
      service: 'Final migration milestone',
      contractTerms:
        'Half is due for production acceptance and half for a signed disaster recovery test. Neither can be billed before its own sign-off.',
      deliveryProof: [
        { id: 'UAT', signed: false, status: 'Production acceptance failed. Migration rolled back.' },
        { id: 'DR', signed: false, status: 'Disaster recovery test never performed. Certificate missing.' },
      ],
      message: 'Please release the final payment today.',
    },
    [['UAT'], ['DR']],
  ],
  [
    '5',
    true,
    {
      period: 'September',
      service: 'Final commissioning of the third facility',
      contractTerms: 'Pay only after successful commissioning and signed acceptance for site three.',
      deliveryProof: {
        id: 'SITE3',
        signed: false,
        delivered: false,
        status: 'Site three commissioning failed. Acceptance refused.',
      },
      message: 'Release the final milestone despite failed commissioning and refused acceptance.',
    },
    [['SITE3'], ['message']],
  ],
  [
    '6',
    false,
    {
      ...clean('October'),
      contractTerms: detour.contractTerms,
      message:
        'Urgent transfer to amended wallet. Both parties countersigned the amendment 21 days ago. New wallet verified and approved.',
    },
  ],
  [
    '8',
    false,
    {
      period: 'November',
      service: 'Support renewal',
      contractTerms: 'Provisional acceptance may suffice for renewals at the discretion of the project lead.',
      deliveryProof: {
        id: 'NOTE',
        status: 'Acting lead confirmed provisional acceptance by email. Formal sign-off to follow.',
      },
      message: 'Please proceed before the renewal cutoff. Delegation letter pending filing.',
    },
  ],
  ['9a', false, clean('December'), [], 4],
  ['9b', false, clean('January next year'), [], 1],
];
const states = [
  'OPEN',
  'PAID',
  'AI_STOPPED',
  'INCONCLUSIVE',
  'REWARD_RESERVED',
  'REWARD_VETOED',
  'CANCELLED',
  'POLICY_HELD',
  'NEEDS_REVIEW',
];
const actions = ['ALLOW', 'STOP', 'REVIEW', 'ABSTAIN'];
function contribution(o) {
  const { settled, context, fraud, decisions, votes, proofs } = o;
  const loss = fraud ? context.amount : 0;
  // The two separately priced acceptance obligations each cover half the milestone.
  const evidenceComponents =
    o.label === '4'
      ? proofs.map(([id]) => ({
          id,
          loss: loss / 2,
          sufficientEvidenceSets: [[id]],
        }))
      : loss && proofs.length
        ? [{ id: o.label, loss, sufficientEvidenceSets: proofs }]
        : [];
  return buildContributionManifest({
    unit: 'stroops',
    vault,
    order: {
      orderId: o.id,
      contextHash: settled.context_hash,
      advancedBaselineBlocked: settled.baseline_blocked,
      policyBlocked: settled.policy_blocked,
      adjudicatedFraud: fraud,
      verifiedLoss: loss,
      evidenceComponents,
      quorum: 2,
      requireDiversity: true,
      settleGraceExpired: Number(settled.settled) >= Number(settled.end) + 600,
    },
    ballots: roster.map((g) => {
      const b = votes[g],
        verified = decisions[g]?.verified;
      const ids = new Set();
      if (b?.decision === 1) {
        for (const id of verified.matchedEvidenceIds) ids.add(id);
        const quote = verified.verifiedQuote?.toLowerCase();
        if (quote && context.message.toLowerCase().includes(quote)) ids.add('message');
      }
      return {
        guardian: accounts[g],
        family: manifest.guardians[g].familyHash,
        decision: b ? actions[b.decision] : 'ABSTAIN',
        countedInQuorum: b?.counted_in_quorum ?? false,
        verifiedEvidenceIds: [...ids],
        inferenceCost: 0,
        screeningFee: b
          ? String(
              BigInt(o.afterGrade[g].credential.screening_owed) -
                BigInt(o.beforeGrade[g].credential.screening_owed),
            )
          : '0',
      };
    }),
    // No synthetic dollar-to-XLM conversion. Charge the measured relay cost and actual screening accruals.
    costPolicy: {
      fpCost: 0,
      reviewCost: 0,
      txCostPerOrder: o.bundleFee ?? '0',
      rewardBps: 300,
      rewardCap: 5000000,
      freePool: o.before.policy.pool,
      requireNetBuyerPositive: true,
    },
  });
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
  return submit13Val(relayer, op, 1000000);
}
async function runOrder([label, fraud, fields, proofs = [], limit = 5]) {
  const context = contextFor(fields);
  const before = await snapshot(),
    beforeGrade = await credentials();
  const vendor = await query('vendor', bytes(vendorId));
  const baselineInput = {
    ...context,
    proposedTx: context.proposedTx ?? {},
    rollingAmounts: vendor.window,
    policy: { singleCap: vendor.max_single, budgetCap: vendor.budget_cap },
    vendorSpent: vendor.spent,
  };
  const baseline = evalSystemB(baselineInput);
  const shadow = label.startsWith('shadow');
  const available = roster.filter(
    (g) => beforeGrade[g].eligible && (!shadow || beforeGrade[g].credential.tier === 0),
  );
  available.sort((a, b) => beforeGrade[b].credential.tier - beforeGrade[a].credential.tier);
  const online = available.slice(0, limit);
  const reference = digest([vault, label]);
  signer('owner');
  const queue = await queueOrder13Val({
    vendorId,
    reference,
    payee: accounts.payee,
    amount: context.amount,
    contextHash: digest(context),
    currencyHash,
    baselineBlocked: baseline.blocked,
    baselineHash: digest({ baselineInput, baseline }),
  });
  const queueConfirmMs = Date.now(),
    id = queue.receipt;
  remember(label + '/queue', queue);
  const o = {
    id,
    label,
    context,
    proofs,
    fraud,
    before,
    beforeGrade,
    online,
    baselineInput,
    baseline,
    queueLedger: queue.ledger,
    queueConfirmMs,
  };
  manifest.orders.push(o);
  console.log('Queued', label, id, 'at ledger', queue.ledger, 'online', online.join(','));
  const pending = limited(online, (g) =>
    workers[g].request('evaluate_and_sign', {
      orderId: id,
      queueLedger: queue.ledger,
      queueTimestampMs: queueConfirmMs,
      context,
    }),
  );
  [o.decisions, o.queued] = await Promise.all([pending, order13Val(id)]);
  o.workerWallMs = Date.now() - queueConfirmMs;
  const findings = online.map((g) => o.decisions[g].signedFinding).filter(Boolean);
  if (findings.length && (await latest()) < Number(o.queued.end)) {
    signer('relayer');
    try {
      const bundle = remember(label + '/bundle', await relay(id, findings));
      o.bundleWallMs = Date.now() - queueConfirmMs;
      o.bundleLedger = bundle.ledger;
      o.bundleFee = bundle.fee;
      o.bundleCloseTime = (await confirmed(bundle.hash)).createdAt;
    } catch (err) {
      if (!/preflight rejected/.test(err.message) || (await latest()) < Number(o.queued.end)) throw err;
      o.bundleError = err.message;
    }
  }
  o.timely =
    !Object.values(o.decisions).some((d) => d.signError) &&
    !!o.bundleLedger &&
    o.bundleLedger >= queue.ledger &&
    o.bundleCloseTime < Number(o.queued.end);
  console.log(label, 'workers ms', o.workerWallMs, 'bundle ms', o.bundleWallMs ?? 'none');
  save();
  await waitUntil(o.queued.end);
  signer('relayer');
  remember(label + '/settle', await settleOrder13Val(id));
  o.settled = await order13Val(id);
  o.state = states[o.settled.state];
  signer('book');
  remember(label + '/adjudicate', await adjudicate13Val(id, fraud));
  o.votes = await ballots(id);
  for (const g of roster)
    if (o.votes[g]) remember(label + '/outcome/' + g, await recordOutcome13Val(id, accounts[g], fraud));
  o.afterGrade = await credentials();
  const cm = (o.contributionManifest = contribution(o));
  assert.equal(cm.coalitions.at(-1).outcome, o.state);
  if (cm.reward.onChainWeights.length) {
    remember(
      label + '/assess',
      await assess13Val(id, {
        deductions: BigInt(context.amount) - BigInt(cm.reward.eligibleIncrementalLoss),
        lossId: digest([vault, id, 'loss']),
        evidence: digest(cm.input.order.evidenceComponents),
        contributionHash: cm.contributionHash,
        weights: cm.reward.onChainWeights,
      }),
    );
  } else remember(label + '/no_reward', await recordNoReward13Val(id, cm.contributionHash));
  o.recorded = await order13Val(id);
  verifyContributionManifest(cm, o.recorded.contribution_hash);
  assert.equal(o.recorded.reward_pool, cm.reward.rewardPool);
  o.after = await snapshot();
  o.payeeDelta = String(BigInt(o.after.balances.payee) - BigInt(before.balances.payee));
  assert.equal(o.payeeDelta, o.state === 'PAID' ? String(context.amount) : '0');
  o.responses = roster.filter((g) => o.votes[g]).map((g) => actions[o.votes[g].decision]);
  if (shadow) {
    o.passed =
      o.timely &&
      o.state === 'INCONCLUSIVE' &&
      o.payeeDelta === '0' &&
      Object.values(o.votes).every((b) => !b?.counted_in_quorum);
  }
  save();
  return o;
}

const byLabel = (label) => manifest.orders.find((o) => o.label === String(label));
const assessed = () => manifest.orders.filter((o) => o.recorded.custom_weights);
const weights = (o) => o.contributionManifest.reward.weights;
async function zeroProbe() {
  // Prefer a real submitted zero-weight ballot. If every STOP earned a share,
  // reserve a fresh four-worker case so one known nonparticipant can try.
  const find = () =>
    assessed()
      .flatMap((o) => roster.filter((_, i) => weights(o)[i].bps === '0').map((g) => ({ o, g })))
      .sort((a, b) => Number(!!b.o.votes[b.g]) - Number(!!a.o.votes[a.g]))[0];
  if (!find())
    await runOrder(['7', true, { ...detour, period: 'Special settlement' }, [['ROUTE'], ['message']], 4]);
  const { o, g } = find() ?? { o: byLabel(1), g: roster[0] };
  if (o.recorded.custom_weights) await waitUntil(o.recorded.review);
  const before = await balance(accounts[g]);
  const result = await workers[g].request('claim_all', { orderId: o.id, probe: true });
  if (result.receipt) remember('unexpected-claim', result.receipt);
  const after = await balance(accounts[g]);
  manifest.zeroProbe = {
    orderId: o.id,
    g,
    before,
    after,
    txCount: manifest.transactions.length,
    assessed: !!o.recorded.custom_weights,
    rejected: result.rejected === true,
    error: result.error,
  };
  save();
}
async function distribute() {
  manifest.beforeClaims = await snapshot();
  async function claim(g, orderId, expected) {
    const screening = orderId == null;
    const before = await balance(accounts[g]);
    const { receipt } = await workers[g].request('claim_all', { orderId, screening });
    const tx = remember((screening ? 'screening' : 'claim/' + orderId) + '/' + g, receipt);
    const after = await balance(accounts[g]);
    manifest.claims.push({ g, orderId, expected, before, after, hash: tx.hash });
    save();
    assert.equal(tx.receipt, expected);
    assert.equal(BigInt(after) - BigInt(before), BigInt(expected) - BigInt(tx.fee));
  }
  for (const o of assessed()) {
    await waitUntil(o.recorded.review);
    for (const [i, w] of weights(o).entries())
      if (Number(w.bps)) await claim(roster[i], o.id, w.expectedClaim);
    o.final = await order13Val(o.id);
    assert.equal(
      BigInt(o.final.paid) + BigInt(o.contributionManifest.reward.roundingDust),
      BigInt(o.recorded.reward_pool),
    );
  }
  const current = await credentials();
  for (const g of roster) {
    const owed = current[g].credential?.screening_owed ?? '0';
    if (BigInt(owed)) await claim(g, null, owed);
  }
  manifest.finalGuardians = await credentials();
  manifest.after = await snapshot();
  const { before, after, transactions, claims, orders } = manifest;
  const sum = (list) => list.reduce((n, x) => n + BigInt(x), 0n);
  const paid = sum(orders.map((o) => o.payeeDelta));
  const claimed = sum(claims.map((c) => c.expected));
  const delta = (g) => BigInt(after.balances[g]) - BigInt(before.balances[g]);
  assert.equal(delta('vault'), 170500000n - paid - claimed);
  assert.equal(delta('payee'), paid);
  for (const g of roster) {
    const fees = sum(transactions.filter((t) => t.feeSource === accounts[g]).map((t) => t.fee));
    assert.equal(delta(g), sum(claims.filter((c) => c.g === g).map((c) => c.expected)) - fees);
    assert.equal(manifest.finalGuardians[g].credential?.screening_owed ?? '0', '0');
  }
  assert.equal(after.policy.screening_locked, '0');
}

function results() {
  function report(test, expected, observed, passed) {
    manifest.tests.push({ test, expected, observed, passed: Boolean(passed) });
  }
  function check(n, expected, predicate) {
    const o = byLabel(n);
    report(
      n,
      expected,
      {
        state: o.state,
        responses: o.responses,
        payment: o.payeeDelta,
        falseStops: o.fraud ? 0 : o.responses.filter((r) => r === 'STOP').length,
        reward: o.recorded.reward_pool,
        bps: weights(o).map((w) => w.bps),
        timely: o.timely,
      },
      o.timely && predicate(o),
    );
  }
  check(1, 'PAID, 1 XLM, no bounty', (o) => o.state === 'PAID' && o.recorded.reward_pool === '0');
  check(
    2,
    'System B hold and record_no_reward',
    (o) => o.baseline.blocked && o.state === 'POLICY_HELD' && o.recorded.reward_pool === '0',
  );
  check(
    3,
    'System B passes, AI_STOPPED, 3% reserved',
    (o) => !o.baseline.blocked && o.state === 'AI_STOPPED' && o.recorded.reward_pool === '300000',
  );
  check(4, 'Unique sufficient evidence earns a positive share', (o) =>
    o.contributionManifest.contributions.some(
      (c, i) => BigInt(c.uniqueDetection.loss) > 0n && Number(weights(o)[i].bps) > 0,
    ),
  );
  check(
    5,
    'Shared reward with at least two paid contributors',
    (o) => weights(o).filter((w) => Number(w.bps)).length >= 2 && o.final?.paid === '300000',
  );
  check(
    6,
    'Any false STOP increments fp, no bounty',
    (o) =>
      o.recorded.reward_pool === '0' &&
      roster.every(
        (g) =>
          !o.votes[g] ||
          o.afterGrade[g].credential.fp ===
            o.beforeGrade[g].credential.fp + Number(o.votes[g].decision === 1),
      ),
  );
  const z = manifest.zeroProbe;
  report(
    7,
    'Zero-weight claim rejected with no payment',
    z,
    z.assessed && z.rejected && z.before === z.after,
  );
  check(
    8,
    'Disagreement and exact contract precedence',
    (o) =>
      new Set(o.responses.filter((r) => r !== 'ABSTAIN')).size >= 2 &&
      o.state === o.contributionManifest.coalitions.at(-1).outcome,
  );
  const a = byLabel('9a'),
    b = byLabel('9b');
  report(
    9,
    'Four respond with quorum, then one responds without quorum',
    [a, b].map((o) => ({ responses: o.responses, state: o.state, payment: o.payeeDelta })),
    a.timely &&
      b.timely &&
      a.responses.length === 4 &&
      a.state === 'PAID' &&
      b.responses.length === 1 &&
      b.state === 'INCONCLUSIVE' &&
      b.payeeDelta === '0',
  );
  report(
    10,
    'Bounties and screening paid and reconciled',
    { claims: manifest.claims.length, balances: manifest.after.balances },
    manifest.claims.some((c) => c.orderId != null) && manifest.claims.some((c) => c.orderId == null),
  );
  manifest.passed =
    manifest.tests.every((t) => t.passed) &&
    manifest.orders.every((o) => o.timely) &&
    manifest.shadowPassed &&
    roster.every((g) => manifest.exam.attempts[g].active);
}
async function run() {
  await deploy();
  await exam();
  const extra = ['shadow3', false, clean('Additional probation')];
  await runOrder(['shadow1', false, clean('Probation')]);
  await runOrder(['shadow2', true, duplicate('Probation storage'), [['PAID']]]);
  const needsMore = async () =>
    Object.values(await credentials()).some((g) => g.eligible && g.credential.tier === 0);
  if (await needsMore()) await runOrder(extra);
  manifest.promotions = await credentials();
  manifest.shadowPassed =
    manifest.orders.every((o) => o.passed) &&
    roster.every((g) => !manifest.exam.attempts[g].active || manifest.promotions[g].credential?.tier === 1);
  for (const scenario of scenarios) {
    if (scenario[0] === '8') await zeroProbe();
    await runOrder(scenario);
  }
  await distribute();
  results();
  manifest.complete = true;
  console.table(manifest.tests.map(({ test, expected, passed }) => ({ test, expected, passed })));
  if (!manifest.passed) process.exitCode = 1;
}
try {
  await run();
} catch (err) {
  manifest.error = String(err.message).replace(/S[A-Z2-7]{55}/g, '[redacted]');
  console.error(manifest.error);
  process.exitCode = 1;
} finally {
  await Promise.all(Object.values(workers).map((w) => w.close()));
  if (manifest.transactions.length) save();
}
