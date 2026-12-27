import test from "node:test";
import assert from "node:assert/strict";
import { practice } from "../dist/replay.js";
test("Practice tests both classes and validates the threshold", () => {
  const rows = new Uint8Array(120);
  for (let i = 0; i < 20; i++) rows[6 * i + 5] = +(i < 10);
  const demo = [{ id: 5, rows, truth: 1023 }];
  assert.deepEqual(practice([0, 0, 0, 1, 0, 1], demo), [
    { id: 5, safe: 10, risk: 10, pass: true },
  ]);
  assert.deepEqual(practice([0, 1, 0, 0, 0, 1], demo), [
    { id: 5, safe: 0, risk: 10, pass: false },
  ]);
  assert.deepEqual(practice([0, 0, 0, 0, 0, 1], demo), [
    { id: 5, safe: 10, risk: 0, pass: false },
  ]);
  for (const w of [
    null,
    {},
    [0, 0, 0, 1, 0, 0],
    [1, 0, 0, 0, 256, 1],
    [1, 0, 0, 0, 0.5, 1],
    Array(6),
  ])
    assert.throws(() => practice(w, demo));
});
import { calculateLoss } from "../dist/rewards.js";
test("Net loss excludes legitimate, offset and residual amounts before flooring the 3 percent premium", () => {
  const f = {
    replay: 400000n,
    legitimate: 50000n,
    offset: 30000n,
    residual: 10001n,
  };
  assert.equal(calculateLoss(f), 309999n);
  assert.equal((calculateLoss(f) * 3n) / 100n, 9299n);
  assert.equal(calculateLoss({ ...f, offset: 900000n }), 0n);
  assert.throws(() => calculateLoss({ ...f, residual: -1n }));
});
