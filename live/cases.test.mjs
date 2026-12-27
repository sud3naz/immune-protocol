import { sample } from "./cases.mjs";
import assert from "node:assert/strict";
import test from "node:test";
const pool = Array.from({ length: 40 }, (_, i) => [
  i + 1,
  18,
  2,
  8,
  77,
  0,
  !!(i % 2),
]);
test("Two fresh balanced rounds without repeats", () => {
  const a = sample(pool, [], 20);
  const b = sample(pool, [
    Buffer.from(a.flatMap((r) => r.row)).toString("hex"),
  ]);
  for (const g of [a, b]) assert.equal(g.filter((r) => r.bad).length, 10);
  assert.equal(new Set([...a, ...b].map((r) => r.row[0])).size, 40);
});
test("Reject duplicates, insufficient data, invalid features and extra fields", () => {
  for (const bad of [
    [...pool, pool[0]],
    pool.slice(0, 18),
    [...pool, [1, 2, 3, 4, 101, 0, true]],
    [...pool, [1, 2, 3, 4, 10, 0, false, "label"]],
  ])
    assert.throws(() => sample(bad, []));
});
