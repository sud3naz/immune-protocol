import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lookup, evidence } from "./reconcile-chain.mjs";
import { score } from "./match-run.mjs";
import { catalog } from "./match.mjs";
import { compare } from "../site/match-compare.js";
import { server, preflightRead } from "../dist/core.js";
import { clean13, testnet13 } from "../dist/thirteen.js";
import {
  Networks,
  TransactionBuilder,
  scValToNative,
} from "@stellar/stellar-sdk";
const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const cfg = read("../site/reconcile-chain.json");
const results = ["", "-validation"].map((s) => {
  const report = read("../site/reconcile-models" + s + ".json");
  const { rows, scores } = score(report, read("./match" + s + "-labels.json"));
  assert.deepEqual(rows, report.rows);
  assert.deepEqual(scores, report.scores);
  return { rows, scores };
});
const lexical = compare(
  results[0].rows,
  catalog.map((c) => ({ text: c.service, expected: c.id })),
  results[1].rows,
);
console.table({ ...results[1].scores, tfidf: lexical.scores });
await testnet13();
assert.deepEqual(cfg.evidence, evidence);
for (const item of cfg.txs) {
  const tx = await preflightRead(() => server.getTransaction(item.hash));
  assert.equal(tx.status, "SUCCESS");
  const outer = TransactionBuilder.fromXDR(
    tx.envelopeXdr.toXdr("base64"),
    Networks.TESTNET,
  );
  assert.equal(Buffer.from(outer.hash()).toString("hex"), item.hash);
  assert.equal(tx.ledger, item.ledger);
  assert.deepEqual(clean13(scValToNative(tx.returnValue)), item.receipt);
  const r = item.receipt;
  if (r.order_id) {
    const { ledger, ...now } = await lookup(r.order_id, r.requested);
    assert.deepEqual(now, r);
    console.log("Order", r.order_id, "verified at ledger", ledger);
  }
}
console.log("Verified", cfg.txs.length, "Testnet transactions");
