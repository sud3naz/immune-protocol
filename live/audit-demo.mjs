import fs from "node:fs";
import { server } from "./dist/core.js";
import { challenge, ticket, identity, payment } from "./dist/arena.js";
import {
  scValToNative,
  TransactionBuilder,
  Networks,
} from "@stellar/stellar-sdk";
import assert from "node:assert/strict";
const data = (name) => JSON.parse(fs.readFileSync("site/" + name + ".json"));
const receipts = data("receipts");
const evidence = {};
async function check(name, hash = receipts[name]) {
  const tx = await server.getTransaction(hash);
  assert.equal(tx.status, "SUCCESS", name);
  evidence[name] = { hash, ledger: tx.ledger, at: tx.createdAt };
  return tx;
}
await check(
  "deploy",
  "6baa6e3eda436576ae5596952750ba8bb73fff39279cd8317c833cb41f0b7d21",
);
await check("arenaLock");
for (const i of [1, 2]) {
  const batch = await challenge(i);
  assert.ok(batch.verified);
  const start = await check("start" + i),
    key = await check("key" + i);
  assert.ok(
    start.createdAt < batch.closes &&
      key.createdAt >= batch.closes &&
      key.createdAt < batch.closes + 300,
  );
  for (const label of ["knn", "allow"]) {
    const file = data(label + i);
    const s = await check(label + i + "seal", file.seal.hash),
      o = await check(label + i + "open", file.open.hash);
    assert.ok(
      s.ledger >= start.ledger &&
        s.createdAt < batch.closes &&
        o.ledger >= key.ledger &&
        o.createdAt < batch.deadline,
    );
    const t = await ticket(i, file.account);
    assert.equal(t.digest, file.seal.digest);
    assert.equal(t.passed, label === "knn");
    assert.equal(t.model, file.model);
    const decisions = Array.from({ length: 20 }, (_, k) => [
      (batch.answers >> k) & 1,
      (t.mask >> k) & 1,
    ]);
    assert.equal(t.tp, decisions.filter(([y, p]) => y && p).length);
    assert.equal(t.tn, decisions.filter(([y, p]) => !y && !p).length);
  }
}
const g = await identity(data("knn1").account);
assert.equal(g.diploma, 2);
for (const key of [
  "graduate",
  "rotateFounder",
  "graduateOrder",
  "graduateVote",
  "coVote1",
  "coVote2",
  "inferenceOrder",
])
  await check(key);
const v = await check("modelVote", data("inference").vote.hash);
assert.equal(
  TransactionBuilder.fromXDR(v.envelopeXdr.toXdr("base64"), Networks.TESTNET)
    .source,
  g.who,
);
const h = await check("arenaHold");
assert.equal(scValToNative(h.returnValue), false);
const a = await payment(0),
  b = await payment(1);
assert.ok(
  a.heldAt &&
    a.stop === 13 &&
    !a.done &&
    a.seats[2] === g.who &&
    b.stop === 4 &&
    b.seats[2] === g.who &&
    !b.heldAt,
);
console.log(
  JSON.stringify(
    { network: "Testnet", evidence, settleReturn: false, g, a, b },
    null,
    2,
  ),
);
