// Public-only audit. Run while Testnet still retains the transaction history.
import { offline, verifyEnvelope } from "./offline.mjs";
import { verifyTraces } from "./dist/trace.js";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { Address, scValToNative } from "@stellar/stellar-sdk";
import { net as n } from "./dist/sdk.js";
import { server, read, u64 } from "./dist/core.js";
import {
  verifyExams,
  verifyBytecode,
  verifyLimitVote,
  hex,
} from "./dist/replay.js";
import { premium } from "./dist/rewards.js";
import { challenge } from "./dist/arena.js";
const file = (s) => JSON.parse(readFileSync("site/" + s + ".json"));
const trial = file("trial"),
  note = file("linear-vote"),
  tx = file("receipts"),
  who = trial.account;
const sha = (b) => createHash("sha256").update(b).digest("hex");
const builds = await verifyBytecode(n);
for (const [i, b] of builds.entries())
  assert.equal(
    b.hash,
    sha(
      readFileSync("../immune_" + ["pilot", "rewards", "proof"][i] + ".wasm"),
    ),
  );
const proof = await verifyExams(n, 3, who);
const vote = await verifyLimitVote(n, who, proof.model, 4, note.evidence);
const cfg = (await read(n, "arena", "policy")).data;
const checks = {};
async function check(
  k,
  target,
  method,
  expected = [],
  hash = tx[k] ?? trial[k]?.hash,
) {
  const t = await server.getTransaction(hash);
  assert.equal(t.status, "SUCCESS", k);
  const envelope = t.envelopeXdr.toXdr("base64");
  const signed = verifyEnvelope(hash, envelope);
  const op = signed.operations[0],
    fn = op.func.invokeContract;
  assert.equal(signed.operations.length, 1);
  assert.equal(
    Address.fromScAddress(fn.contractAddress).toString(),
    n[target],
    k,
  );
  assert.equal(fn.functionName.toString(), method, k);
  const approvals = op.auth.map((a) => {
    const c = a.credentials;
    if (c.type === "sorobanCredentialsSourceAccount")
      return op.source ?? signed.source;
    return Address.fromScAddress((c.address ?? c.addressV2).address).toString();
  });
  if (expected.length)
    assert.deepEqual(approvals.slice().sort(), expected.slice().sort(), k);
  checks[k] = {
    hash,
    target,
    envelope,
    result: t.resultXdr.toXdr("base64"),
    ledger: t.ledger,
    time: Number(t.createdAt),
    method,
    source: signed.source,
    approvals,
  };
  return {
    ...checks[k],
    args: fn.args.map((x) => scValToNative(x)),
    value: t.returnValue ? scValToNative(t.returnValue) : null,
  };
}
const bind = await check("bind", "proof", "bind", [who]);
assert.equal(bind.args[0], 3);
assert.equal(hex(bind.value), proof.model);
let last = bind.ledger;
for (const i of [3, 4]) {
  const batch = await challenge(i);
  const start = await check(
    "start" + i,
    "arena",
    "start_round",
    cfg.panel.slice(3, 5),
  );
  const key = await check("key" + i, "arena", "open_key");
  const lock = await check("seal" + i, "arena", "seal", [who]);
  const opening = await check("open" + i, "arena", "unseal", [who]);
  assert.ok(
    start.args[0] === i &&
      key.args[0] === i &&
      lock.args[1] === i &&
      opening.args[1] === i,
  );
  assert.ok(
    start.ledger <= lock.ledger &&
      lock.time < batch.closes &&
      key.time >= batch.closes &&
      key.ledger <= opening.ledger &&
      opening.time < batch.deadline,
  );
  for (const j of [0, 1]) {
    const signer = proof.authors[j];
    const p = await check("publish" + i + j, "proof", "publish", [signer]);
    const o = await check("reveal" + i + j, "proof", "reveal");
    assert.equal(o.source, signer);
    assert.deepEqual(p.args.slice(0, 2), [i, j]);
    assert.deepEqual(o.args.slice(0, 2), [i, j]);
    assert.ok(
      p.ledger >= last && p.ledger <= start.ledger && o.ledger >= key.ledger,
    );
    assert.equal(hex(p.args[3]), trial["publish" + i + j].digest);
  }
  last = opening.ledger;
}
const certify = await check("cert", "proof", "certify");
assert.ok(certify.ledger >= last && hex(certify.value.model) === proof.model);
const promoted = await check("admit-" + who, "arena", "promote", [
  ...cfg.panel.slice(0, 2),
  ...cfg.panel.slice(3, 5),
  who,
]);
const scheduled = await check("linearOrder", "arena", "queue", [cfg.owner]);
const voted = await check("linearVote", "arena", "flag", [who], note.vote.hash);
assert.ok(
  certify.ledger <= promoted.ledger &&
    promoted.ledger <= scheduled.ledger &&
    scheduled.ledger <= voted.ledger,
);
assert.equal(hex(voted.args[2]), note.digest);
const cases = [];
for (const id of [2, 3]) {
  const tag = id === 2 ? "p5" : "p6",
    audit = file(tag + "audit");
  const o = (await read(n, "arena", "read", u64(id))).data;
  const c = await premium(n, id);
  await verifyTraces(
    n,
    c,
    audit,
    [0, 2, 3].map((j) => file(tag + "note" + j)),
  );
  const order = await check(tag + "order", "arena", "queue", [cfg.owner]);
  assert.equal(order.value, BigInt(id));
  for (const j of [0, 2, 3]) {
    const flagged = await check(tag + "flag" + j, "arena", "flag", [
      o.seats[j],
    ]);
    assert.equal(flagged.args[0], BigInt(id));
    assert.equal(
      hex(o.notes[j]),
      sha(readFileSync("site/" + tag + "note" + j + ".json")),
    );
  }
  const stop = await check(tag + "settle", "arena", "settle", [cfg.owner]);
  assert.equal(stop.value, false);
  assert.equal(stop.ledger, o.ledger);
  const commits = [],
    reveals = [];
  for (const j of [0, 1]) {
    const signer = cfg.panel[6 + j];
    commits.push(
      (await check(tag + "commit" + j, "arenaRewards", "commit", [signer]))
        .ledger,
    );
    const report = await check(tag + "attest" + j, "arenaRewards", "attest", [
      signer,
    ]);
    reveals.push(report.ledger);
    const replay = report.args[2].replay;
    assert.equal(hex(replay.snapshot), sha(JSON.stringify(audit.snap)));
    assert.equal(
      c.reports[j].trace,
      sha(JSON.stringify({ snap: audit.snap, trace: audit.traces[j] })),
    );
    assert.equal(
      audit.traces[j].hash,
      sha(readFileSync(j === 0 ? "../immune_pilot.wasm" : "claims.mjs")),
    );
    assert.ok(
      o.amount === BigInt(audit.snap.amount) &&
        replay.at === o.attempted_at &&
        o.to === audit.snap.to &&
        audit.snap.order === id,
    );
    assert.deepEqual(
      [
        replay.held_out,
        replay.held_in,
        replay.reference_out,
        replay.reference_in,
      ].map(Number),
      audit.traces[j].result.flows,
    );
  }
  assert.ok(Math.max(...commits) <= Math.min(...reveals));
  assert.equal(c.matched, id === 3);
  if (c.evidence) {
    assert.equal(c.evidence, sha(JSON.stringify(audit)));
    await check(tag + "grade", "arena", "grade", cfg.panel.slice(3, 5));
    await check(
      tag + "submit",
      "arenaRewards",
      "submit",
      cfg.panel.slice(8, 10),
    );
    for (let i = 0; i < 3; i++)
      await check(tag + "judge" + i, "arenaRewards", "judge", [
        cfg.panel[8 + i],
      ]);
    assert.equal(c.loss, "400000");
    if (c.status === "Notice") {
      assert.equal(c.until, checks.p6judge2.time + 3 * 86400);
      assert.deepEqual(
        [c.award, c.locked, c.free, c.paid],
        ["12000", "12000", "88000", "0"],
      );
    }
  }
  cases.push(c);
}
const evidence = {
  network: "Testnet",
  synthetic: true,
  builds,
  who,
  ballot: note,
  snapshots: ["p5", "p6"].map((tag) => ({
    audit: file(tag + "audit"),
    notes: [0, 2, 3].map((i) => file(tag + "note" + i)),
  })),
  weights: proof.weights,
  model: proof.model,
  vote,
  rounds: proof.rounds.map((r) => ({ ...r, rows: hex(r.rows) })),
  cases,
  checks,
};
await offline(evidence, n);
writeFileSync("site/audit-v6.json", JSON.stringify(evidence, null, 2));
console.log(
  "Verified",
  Object.keys(checks).length,
  "transactions",
  cases.map((c) => c.status),
);
