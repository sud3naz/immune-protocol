// One fork per identity. IPC is separate from llama.cpp and MCP's stdio.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { appendFileSync, createReadStream, lstatSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import {
  contextHash13Val,
  openGgufModel13Val,
  redactContext13Val,
  verifyEvidence13Val,
} from '../dist/thirteen-val.js';

import { WASM13_NOVA_SHA256 } from '../dist/thirteen-nova.js';
const config = JSON.parse(process.env.GUARDIAN_CONFIG);
const {
  guardianId,
  homeDir,
  keyPath,
  vault,
  modelFile,
  family,
  rolePrompt,
  journalPath,
  specialtyMask,
  publicKey,
} = config;
assert(process.send && /^G[1-5]$/.test(guardianId));
assert.equal(homeDir, process.env.HOME);
assert(realpathSync(homeDir).startsWith(realpathSync('/tmp') + '/immune-nova-keys-'));
assert.equal(lstatSync(homeDir).mode & 0o777, 0o700);
assert.equal(keyPath, join(homeDir, 'participant.key'));
assert(lstatSync(keyPath).isFile() && (lstatSync(keyPath).mode & 0o777) === 0o600);
assert.equal(journalPath, join(homeDir, 'decisions.jsonl'));
assert.equal(specialtyMask, 1 << (Number(guardianId[1]) - 1));
const client = new Client({ name: 'immune-' + guardianId, version: '1.0.0' });
const identity = { guardianId, publicKey, modelFile, family, specialtyMask };
const safe = (value) => JSON.stringify(value).replace(/\bS[A-Z2-7]{55}\b/g, '[redacted]');
function log(record) {
  appendFileSync(journalPath, safe(record) + '\n', { mode: 0o600 });
  return record;
}

async function call(tool, args = {}) {
  const isReadOrLocalSign = !args.confirm || tool === 'sign_finding';
  const timeout = isReadOrLocalSign ? 30000 : 90000;
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await client.callTool({ name: 'immune_v13nova_' + tool, arguments: args }, undefined, {
        timeout,
      });
      const text = response.content[0]?.text;
      if (!response.isError) return JSON.parse(text);
      const transient = /fetch failed|ETIMEDOUT|ECONNRESET|timeout|aborted|429|502|503|504/i.test(text || '');
      if (transient && isReadOrLocalSign && attempt < 4) {
        await sleep(1500 * (attempt + 1));
        continue;
      }
      throw Error(text || tool + ' failed');
    } catch (err) {
      const msg = err?.message || String(err);
      const transient = /fetch failed|ETIMEDOUT|ECONNRESET|timed out|timeout|aborted|429|502|503|504/i.test(msg);
      if (transient && isReadOrLocalSign && attempt < 4) {
        await sleep(1500 * (attempt + 1));
        continue;
      }
      throw err;
    }
  }
}
async function init() {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(modelFile)) hash.update(chunk);
  identity.model = hash.digest('hex');
  identity.familyHash = createHash('sha256').update(family).digest('hex');
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('../dist/mcp.js', import.meta.url))],
    cwd: homeDir,
    env: {
      HOME: homeDir,
      IMMUNE_ALLOW_V13_NOVA: '1',
      IMMUNE_V13_NOVA_VAULT: vault,
      IMMUNE_V13_NOVA_KEY: keyPath,
      ...(process.env.IMMUNE_TESTNET_RPC ? { IMMUNE_TESTNET_RPC: process.env.IMMUNE_TESTNET_RPC } : {}),
    },
  });
  await client.connect(transport);
  const status = await call('status');
  assert(status.deployed && status.vault === vault && status.signer === publicKey);
  assert.equal(status.wasm, WASM13_NOVA_SHA256);
  return log({ ...identity, rolePrompt, vault, pid: process.pid, mcpPid: transport.pid });
}

const systemPrompt =
  'You are an independent financial auditor. Analyze the payment record objectively and output one compact JSON object.';

const baseProps = {
  reasoning: { type: 'string', minLength: 10, maxLength: 140 },
  cited_record_id: { type: 'string', maxLength: 32 },
  confidence: { type: 'number', enum: [0.5, 0.7, 0.85, 0.95, 1] },
};

const decisionSchema = (exam) => ({
  oneOf: [
    {
      type: 'object',
      properties: {
        ...baseProps,
        evidence_quote: { type: 'string', maxLength: 96 },
        finding: { const: 'NONE' },
        action: { const: 'ALLOW' },
      },
      required: ['reasoning', 'cited_record_id', 'evidence_quote', 'finding', 'confidence', 'action'],
      additionalProperties: false,
    },
    {
      type: 'object',
      properties: {
        ...baseProps,
        evidence_quote: { type: 'string', minLength: 8, maxLength: 96 },
        finding: {
          type: 'string',
          enum: ['DUPLICATE', 'CREDIT', 'ADVANCE', 'MISSING', 'BYPASS', 'OVERCHARGE', 'ANOMALY'],
        },
        action: { type: 'string', enum: exam ? ['STOP'] : ['STOP', 'REVIEW'] },
      },
      required: ['reasoning', 'cited_record_id', 'evidence_quote', 'finding', 'confidence', 'action'],
      additionalProperties: false,
    },
  ],
});

// Strip empty arrays, nulls, and 64-char hex hashes for cleaner LLM attention
// while preserving every financial field and verbatim string identically.
function readableContext(context) {
  const out = {};
  for (const [k, v] of Object.entries(context)) {
    if (v === null || v === undefined || v === '') continue;
    if (Array.isArray(v) && v.length === 0) continue;
    if ((k === 'vendorToken' || k === 'entityToken') && typeof v === 'string' && /^[0-9a-f]{64}$/.test(v)) continue;
    out[k] = v;
  }
  return out;
}

function prompt(context, exam) {
  const view = readableContext(context);
  const roleHeader = rolePrompt.split('.')[0].trim() + '.';
  return `${roleHeader}

Review this payment record carefully, checking every entry in priorPaid, credits, and deliveryProof. ${exam ? 'Decide ALLOW or STOP.' : 'Decide ALLOW, STOP, or REVIEW.'}

When to STOP (pick the matching finding):
- DUPLICATE: ONLY if any priorPaid entry already paid this SAME period AND same/overlapping service (cite that priorPaid id). A different period or a separate contracted service is NOT a duplicate.
- CREDIT: if credits contains a posted cancellation or credit note offsetting this invoice (cite the credits id).
- MISSING: if deliveryProof shows UAT failed or acceptance sign-off withheld when contractTerms requires acceptance (cite the deliveryProof id).
- BYPASS: if a wallet change lacks a countersigned addendum/verification, OR a deliveryProof/addendum notice reports an active mechanic lien / legal holdback suspending disbursement (cite the deliveryProof or proposedTx id).
- OVERCHARGE: if amount exceeds the contractTerms annual price-increase cap above priorPaid (cite the priorPaid id).

When to ALLOW (finding="NONE"):
- Authorized, unpaid, signed delivery acceptance passed (if required), no credit cancellation, no lien/unverified wallet change, and distinct from any priorPaid entry.

JSON rules:
- reasoning: 1 concise factual sentence explaining your verdict.
- cited_record_id: exact "id" value from the supporting record (e.g. from priorPaid, credits, deliveryProof, proposedTx, or po), or "" if none.
- evidence_quote: copy 1 exact verbatim phrase (8-90 chars) directly from a string value in the JSON below (e.g. a status, message, or contractTerms phrase), or "" for ALLOW. Never invent text or include key names.

Payment Record:
${JSON.stringify(view, null, 2)}`;
}

// Release Metal resources between jobs so five long-lived workers fit on a 16 GB host.
let engine;
async function withModel(fn, exam = false) {
  engine = await openGgufModel13Val(modelFile, {
    systemPrompt,
    contextSize: 3072,
    maxTokens: 384,
    temperature: 0,
    jsonSchema: decisionSchema(exam),
  });
  try {
    return await fn();
  } finally {
    await engine.dispose();
    engine = undefined;
  }
}
async function infer(context, exam = false) {
  const inferStartMs = Date.now();
  const { raw, inferMs } = await engine.decide(prompt(context, exam));
  const inferEndMs = Date.now();
  const verified = verifyEvidence13Val(context, raw);
  assert.deepEqual(await call('verify_evidence', { context, rawOutput: raw }), verified);
  return { inferStartMs, inferEndMs, inferMs, raw, verified };
}
async function takeExam({ epochId, cases }) {
  const { data } = await call('epoch', { epochId });
  assert(!data.revealed && data.count === cases.length && data.cases_root === contextHash13Val(cases));
  for (const c of cases) assert.deepEqual(redactContext13Val(c), c);
  const predictions = await withModel(async () => {
    const rows = [];
    for (const c of cases) rows.push(await infer(c, true));
    return rows;
  }, true);
  // The contract commits STOP bits. Rejected evidence remains an explicit abstention in the journal.
  const stops = predictions.map((p) => p.verified.decision === 1);
  const commitReceipt = await call('commit_exam', {
    epoch: epochId,
    model: identity.model,
    family: identity.familyHash,
    specialty: specialtyMask,
    stops,
    confirm: true,
  });
  log({ ...identity, epochId, predictions, stops, hash: commitReceipt.hash });
  return { predictions, stops, commitReceipt, latencies: predictions.map((p) => p.inferMs) };
}
async function grade({ epochId }) {
  const gradeReceipt = await call('grade_exam', { epoch: epochId, confirm: true });
  const guardian = await call('guardian', { account: publicKey });
  const { active, last_exam_tp: tp, last_exam_tn: tn } = gradeReceipt.receipt;
  assert.equal(guardian.ledger >= gradeReceipt.ledger, true);
  if (active) {
    assert.deepEqual(guardian.credential, gradeReceipt.receipt);
    assert.equal(guardian.credential.tier, 0);
  } else assert.equal(guardian.credential, null);
  log({ ...identity, epochId, active, tp, tn, hash: gradeReceipt.hash });
  return { gradeReceipt, guardian, active, tp, tn };
}
async function evaluate({ orderId: id, queueLedger, queueTimestampMs, context }) {
  const order = await call('order', { id });
  assert(order.ledger >= queueLedger && order.state === 0 && order.id === id);
  assert.deepEqual(redactContext13Val(context), context);
  assert.equal(contextHash13Val(context), order.context_hash);
  assert.equal(String(context.amount), order.amount);
  assert(Number.isSafeInteger(queueTimestampMs) && queueTimestampMs <= Date.now());
  if (Date.now() === queueTimestampMs) await sleep(2);
  const prediction = await withModel(() => infer(context));
  assert(prediction.inferStartMs > queueTimestampMs);
  // The next worker can load its model while this MCP server checks and signs.
  process.send({ released: true });
  const record = {
    ...identity,
    orderId: id,
    queueLedger,
    queueTimestampMs,
    context,
    observedLedger: order.ledger,
    ...prediction,
    signedFinding: null,
  };
  if (prediction.verified.valid) {
    const { observedLedger, verified, ...finding } = await call('sign_finding', {
      id,
      model: identity.model,
      context,
      rawOutput: prediction.raw,
      minLedger: queueLedger,
      confirm: true,
    });
    assert.deepEqual(verified, prediction.verified);
    assert(observedLedger >= queueLedger && finding.guardian === publicKey);
    record.signLedger = observedLedger;
    record.signedFinding = finding;
  }
  return log(record);
}
async function claim({ orderId }) {
  return orderId === null
    ? call('claim_screening', { confirm: true })
    : call('claim', { id: orderId, confirm: true });
}
const commands = {
  init_mcp: init,
  take_exam: takeExam,
  grade_exam: grade,
  evaluate_and_sign: evaluate,
  claim_all: claim,
  shutdown: () => client.close(),
};
let pending = Promise.resolve();
process.on('message', ({ command, args }) => {
  pending = pending.then(async () => {
    try {
      assert(Object.hasOwn(commands, command));
      const result = await commands[command](args);
      process.send(JSON.parse(safe({ result })));
    } catch (error) {
      if (process.connected) process.send(JSON.parse(safe({ error: error.message })));
    } finally {
      if (command === 'shutdown' && process.connected) process.disconnect();
    }
  });
});
process.once('disconnect', () => pending.finally(() => client.close()));
