import assert from "node:assert/strict";
import { xdr, Keypair } from "@stellar/stellar-sdk";
import { plan } from "./join.mjs";
import { net } from "../dist/sdk.js";
import { verifyHistory, joinHash, rolling } from "../dist/mandate.js";
import { bytes, verifyStatements } from "../dist/seven.js";
import { journal, checkEnvelope, reconcile } from "../dist/books.js";
import profile from "../site/plan10.json" with { type: "json" };
import c from "../site/ten.json" with { type: "json" };
import bills from "../site/bills10.json" with { type: "json" };
import h from "../site/history10.json" with { type: "json" };
import records from "../site/ten-records.json" with { type: "json" };
import tx from "../site/receipts.json" with { type: "json" };
import a from "../site/archive10.json" with { type: "json" };
const p = plan(profile),
  hash = await joinHash(net, c, p);
verifyHistory(net, p, h);
assert.equal(a.consents.length, 3);
for (const [i, s] of a.consents.entries())
  assert(Keypair.fromPublicKey(c.witnesses[i]).verify(bytes(hash), bytes(s)));
const window = p.samples.slice();
let spent = 0n;
for (const id of [0, 1, 2]) {
  const row = a.rows[id],
    b = bills[id],
    amount = BigInt(b.amount);
  assert.equal(row.hash, tx["v10-" + id + "-settle"]);
  const { ref } = await journal(c.vault, b);
  await reconcile(
    c,
    b,
    {
      to: b.to,
      amount,
      until: BigInt(b.until),
      signatures: row.signatures.map(bytes),
    },
    net.asset,
    ref,
  );
  assert.equal(row.spent, String(spent));
  const r = rolling(p, window, b.to, amount, BigInt(row.spent));
  const stop = r.high || r.changed || r.budget;
  assert.equal(stop, id !== 0);
  checkEnvelope(
    row.hash,
    { order: BigInt(id), ledger: row.ledger },
    c.vault,
    b,
    !stop,
    row.envelope,
    xdr.TransactionMeta.fromXdr(row.meta, "base64"),
  );
  for (const [seat, indices] of [
    [0, [0, 1]],
    [1, [1, 2]],
    [3, [0, 2]],
  ]) {
    const pair = records[id][seat];
    assert.deepEqual(
      pair.map((x) => x.index),
      indices,
    );
    for (const t of pair) {
      assert.deepEqual(t.record.checks.samples, window.map(String));
      assert.equal(t.record.checks.mandate, hash);
      assert.equal(t.record.checks.ref, ref);
      assert.deepEqual(t.record.checks.risk, {
        ...r,
        median: String(r.median),
        mad: String(r.mad),
        spent: row.spent,
      });
    }
    await verifyStatements(
      c,
      pair[0].record.subject,
      stop,
      amount,
      pair,
      undefined,
      stop,
    );
  }
  const machines = Object.values(records[id])
    .flat()
    .map((t) => t.record.machine);
  assert.equal(new Set(machines.map((x) => x.split("/")[1])).size, 3);
  if (!stop) {
    window.shift();
    window.push(amount);
    spent += amount;
  }
}
console.log(
  "Archive consistent. Does not verify ledger inclusion, running code, operator ownership or on-chain vote subjects.",
);
