import c from "../site/eight.json" with { type: "json" };
import entry from "../site/book8.json" with { type: "json" };
import archive from "../site/archive8.json" with { type: "json" };
import tx from "../site/receipts.json" with { type: "json" };
import records from "../site/eight-records.json" with { type: "json" };
import { xdr } from "@stellar/stellar-sdk";
import { checkEnvelope, journal } from "../dist/books.js";
import { verifyStatements } from "../dist/seven.js";
import { pairs8 } from "../dist/eight.js";
import assert from "node:assert/strict";
const { ref } = await journal(c.vault, entry);
assert.equal(archive.length, 2);
for (const id of [0, 1]) {
  const row = archive[id],
    hash = tx["v8-" + id + "-settle"];
  assert.equal(row.hash, hash);
  assert.equal(row.id, id);
  checkEnvelope(
    hash,
    { order: BigInt(id), ledger: row.ledger },
    c.vault,
    entry,
    !id,
    row.envelope,
    xdr.TransactionMeta.fromXdr(row.meta, "base64"),
  );
  for (const seat of [0, 1, 3]) {
    const pair = records[id][seat];
    assert.deepEqual(
      pair.map((p) => p.index),
      pairs8(seat),
    );
    for (const p of pair) {
      assert.equal(p.record.checks.ref, ref);
      assert.equal(p.record.checks.previous, id ? archive[0].hash : null);
    }
    await verifyStatements(
      c,
      pair[0].record.subject,
      !!id,
      BigInt(entry.amount),
      pair,
      undefined,
      !!id,
    );
  }
}
console.log(
  "Archive consistency only. Two fee-source signatures, 12 witness signatures and native transfer metadata checked. No independent ledger inclusion proof.",
);
