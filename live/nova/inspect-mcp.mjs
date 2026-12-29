// A wallet-free audit of the published NOVA run using the actual stdio client.
// Live Testnet reads only. Use nova-audit.mjs for the full transaction replay.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { NOVA_SHADOW_CASES, NOVA_SCENARIOS } from './scenarios.mjs';
import { orderContext } from './nova-audit.mjs';
import { WASM13_NOVA_SHA256 } from '../dist/thirteen-nova.js';

const manifest = JSON.parse(readFileSync(new URL('../site/nova-evidence.json', import.meta.url), 'utf8'));
assert.equal(manifest.network, 'Testnet');
assert.equal(manifest.version, 'v13-nova');
assert.equal(manifest.complete, true, 'Wait for a complete run before checking its public receipts.');
assert.equal(manifest.wasm, WASM13_NOVA_SHA256);
assert.equal(manifest.guardians.length, 5);
const cases = [...NOVA_SHADOW_CASES, ...NOVA_SCENARIOS];
const orders = [...manifest.shadowOrders, ...manifest.scenarios];
assert.deepEqual(orders.map(o => o.scenarioId), cases.map(s => s.id));
const client = new Client({ name: 'nova-read-check', version: '1.0' });
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [fileURLToPath(new URL('../dist/mcp.js', import.meta.url))],
  env: { IMMUNE_V13_NOVA_VAULT: manifest.vault, IMMUNE_ALLOW_V13_NOVA: '0' },
});
const required = ['status', 'epoch', 'guardian', 'order', 'ballot', 'redact_preview', 'verify_evidence'];
async function call(tool, args = {}) {
  assert(required.includes(tool));
  const result = await client.callTool({ name: 'immune_v13nova_' + tool, arguments: args });
  if (result.isError) throw Error(tool + ' failed. Check Testnet availability and ledger retention.');
  return JSON.parse(result.content[0].text);
}

try {
  await client.connect(transport);
  const tools = (await client.listTools()).tools.filter(t => t.name.startsWith('immune_v13nova_'));
  assert(tools.every(t => t.annotations?.readOnlyHint === true));
  for (const name of required) assert(tools.some(t => t.name === 'immune_v13nova_' + name));
  const status = await call('status');
  assert.equal(status.signer, null);
  assert.equal(status.vault, manifest.vault);
  assert.equal(status.wasm, manifest.wasm);
  assert.equal(status.data.reward_bps, 300);
  const epoch = await call('epoch', { epochId: 0 });
  assert(epoch.data.revealed && epoch.data.count === 4);
  console.log('Stellar Testnet · read-only MCP · ledger', status.ledger, status.vault);
  for (const guardian of manifest.guardians) {
    const current = await call('guardian', { account: guardian.account });
    assert.equal(current.account, guardian.account);
    assert.equal(!!current.credential, guardian.exam.admitted);
    if (current.credential) assert.equal(current.credential.model, guardian.modelSha256);
  }
  let paid = 0n;
  for (const [i, order] of orders.entries()) {
    const id = order.orderId;
    const context = orderContext(cases[i]);
    const bill = await call('order', { id });
    const envelope = await call('redact_preview', { context });
    assert.equal(envelope.context_hash, bill.context_hash);
    assert.equal(bill.amount, order.testnetAmountStroops);
    assert(bill.ledger >= order.timing.queueLedger);
    const settled = manifest.transactions.find(t => t.hash === order.txs.settle);
    // A successful assessment moves the bill from settlement into REWARD_RESERVED.
    assert.equal(bill.state, order.txs.assess ? 4 : settled.receipt);
    assert.equal(bill.reward_pool, order.contribution.rewardPoolStroops);
    assert.equal(bill.paid, order.contribution.paidStroops);
    assert.equal(bill.contribution_hash, order.contribution.contributionHash);
    assert.equal(bill.adjudicated_fraud, order.settlement.adjudicatedFraud);
    let votes = 0, rejected = 0, claims = 0n;
    for (const d of order.guardianDecisions) {
      const account = manifest.accounts[d.id];
      const { data: vote } = await call('ballot', { id, account });
      const checked = await call('verify_evidence', { context, rawOutput: d.raw });
      assert.deepEqual(checked, d.verified);
      assert.equal(!!vote, !!d.signedFinding);
      if (!checked.valid) {
        assert(!vote && d.decision === 'ABSTAIN' && BigInt(d.bountyStroops) === 0n);
        rejected++;
      }
      if (!vote) continue;
      assert.equal(d.signedFinding.guardian, account);
      for (const field of ['model', 'decision', 'evidence_root', 'confidence_bps', 'finding_code'])
        assert.equal(vote[field], d.signedFinding[field]);
      assert.equal(vote.evidence_root, checked.evidenceRoot);
      assert.equal(vote.decision, checked.decision);
      assert.equal(vote.counted_in_quorum, d.countedInQuorum);
      assert.equal(vote.graded, true);
      assert.equal(vote.contrib_weight, d.weightBps);
      assert.equal(vote.claimed, BigInt(d.bountyStroops) > 0n);
      assert.equal(BigInt(d.bountyStroops), BigInt(bill.reward_pool) * BigInt(vote.contrib_weight) / 10000n);
      claims += BigInt(d.bountyStroops);
      votes++;
    }
    assert.equal(claims, BigInt(bill.paid));
    paid += claims;
    console.log(order.scenarioId, order.settlement.state, { votes, rejected, bountyStroops: bill.paid });
  }
  assert.equal(String(paid), manifest.totals.testnetBountyPaidStroops);
  console.log('Testnet bounty claims matched:', String(paid), 'stroops. Screening fees excluded.');
} finally {
  await client.close();
}
