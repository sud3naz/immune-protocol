import test from "node:test";
import assert from "node:assert/strict";
import { verifyPair } from "../dist/seven.js";
import manifest from "../site/seven.json" with { type: "json" };
import evidence from "../site/seven-records.json" with { type: "json" };
const pair = evidence[0][0],
  subject = pair[0].record.subject;
test("Check two public execution receipts against raw witness keys", async () => {
  const result = await verifyPair(manifest, subject, true, 400000n, pair);
  assert.deepEqual(
    result.map((s) => s.index),
    [0, 1],
  );
});
test("Reject repeated, swapped, altered and cross-order signatures", async () => {
  const forged = structuredClone(pair);
  forged[0].record.ledger += 1;
  for (const bad of [
    forged,
    [pair[0], pair[0]],
    [pair[1], pair[0]],
    evidence[1][0],
    pair.slice(1),
  ])
    await assert.rejects(verifyPair(manifest, subject, true, 400000n, bad));
  await assert.rejects(
    verifyPair({ ...manifest, tee: true }, subject, true, 400000n, pair),
  );
  await assert.rejects(verifyPair(manifest, subject, false, 400000n, pair));
});
