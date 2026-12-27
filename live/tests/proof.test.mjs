import { test } from "node:test";
import assert from "node:assert/strict";
import { net } from "../dist/sdk.js";
import { modelId, infer, pinned, certificate, source } from "../dist/proof.js";
import { requireCertificate } from "../dist/admission.js";
import { premium, split } from "../dist/rewards.js";
import { verifyExams, replay, verifyBytecode, hex } from "../dist/replay.js";
import { combine } from "../dist/sources.js";
import { identity, payment } from "../dist/arena.js";
const account = "GCKKS6QYPVQBTNVCGKMIPL4ZKB6DN7WIVHDSCWJ6LJUHH7BNQNNDTOYC";
const weights = [3, 4, 3, 5, 1, 3];
const model =
  "b8fd818c1d855108e58ca7711cf645b370333e2fe049e25ac39751da5f8d3993";
test("Model byte range, threshold, strict boundaries and signal ordering", () => {
  for (const w of [
    null,
    [],
    [0, 2, 3, 4, 5, 0],
    [0, 1, 2, 3, -1, 1],
    [256, 1, 1, 1, 1, 1],
    [1.1, 2, 3, 4, 5, 6],
  ])
    assert.throws(() => modelId(w));
  assert.equal(modelId(weights), model);
  const ok = {
    amount: 50,
    remaining: 50,
    approvals: 2,
    ageDays: 7,
    outflowPercent: 80,
    repeat: false,
  };
  assert.equal(infer(weights, ok), false);
  for (const x of [
    { amount: 51 },
    { approvals: 1 },
    { ageDays: 6 },
    { repeat: true },
  ])
    assert.equal(infer(weights, { ...ok, ...x }), true);
  assert.equal(
    infer(weights, { ...ok, ageDays: 6, outflowPercent: 79 }),
    false,
  );
  assert.equal(infer(weights, { ...ok, outflowPercent: 95 }), false);
});
test("Exact reward conservation and seat accounting with rounding", () => {
  for (const total of [12000n, 12001n, 12002n, 2n ** 90n]) {
    const parts = split(total, 13, 5);
    assert.deepEqual(
      parts.map((x) => x.paid),
      [true, true, false],
    );
    assert.equal(
      parts.reduce((s, p) => s + BigInt(p.amount), 0n),
      total,
    );
    assert.ok(BigInt(parts[0].amount) - BigInt(parts[2].amount) <= 1n);
  }
  for (const [mask, collected] of [
    [0, 0],
    [13, 2],
    [33, 0],
    [1, 1.5],
  ])
    assert.throws(() => split(5n, mask, collected));
});
test("Testnet code identity, two-author commitments, model replay, admission and actual vote", async () => {
  assert.equal((await verifyBytecode(net)).length, 3);
  const r = await verifyExams(net, 3, account);
  assert.equal(r.model, model);
  assert.deepEqual(r.weights, weights);
  assert.deepEqual(
    r.rounds.map((x) => x.correct),
    [20, 20],
  );
  const parts = await Promise.all([source(3, 0), source(3, 1)]);
  const joined = combine(net.proof, 3, parts, parts);
  assert.equal(joined.mask, r.rounds[0].truth);
  assert.equal(joined.rows.toString("hex"), hex(r.rounds[0].rows));
  assert.throws(() => combine(net.proof, 4, parts, parts));
  assert.throws(() => combine(net.proof, 3, [parts[1], parts[0]], parts));
  assert.throws(() =>
    combine(
      net.proof,
      3,
      [{ ...parts[0], salt: "ee".repeat(32) }, parts[1]],
      parts,
    ),
  );
  assert.ok(
    r.rounds.some((x) =>
      replay([0, ...weights.slice(1)], x.rows).some(
        (y, i) => y.stop !== !!(x.mask & (1 << i)),
      ),
    ),
  );
  assert.equal((await certificate(3, account)).model, model);
  assert.equal((await pinned(3, account)).model, model);
  const req = {
    account,
    model,
    operator: "aa".repeat(32),
    round: 4,
    expires: 1900000000,
    flow: false,
    family: 7,
  };
  await requireCertificate(req);
  await assert.rejects(
    requireCertificate({ ...req, model: "bb".repeat(32) }),
    /certificate/,
  );
  const g = await identity(account),
    o = await payment(4);
  assert.equal(g.diploma, 4);
  assert.equal(o.seats[2], account);
  assert.equal(o.models[2], model);
  assert.equal(o.stop, 4);
});
test("V5 Testnet controls distinguish an independent limit from duplicate risk", async () => {
  const no = await premium(net, 2);
  assert.equal(no.status, "Ineligible");
  assert.ok(no.reports.every((x) => !x.checks && x.reference === "0"));
  const yes = await premium(net, 3);
  assert.ok(
    yes.matched &&
      yes.heldAttempt &&
      yes.reports.every(
        (x) => x.checks && x.reference === "400000" && x.held === "0",
      ),
  );
  assert.equal(yes.ceiling, "30000");
  if (["Notice", "Final", "Dispute"].includes(yes.status)) {
    assert.equal(yes.loss, "400000");
    assert.equal(yes.award, "12000");
    assert.deepEqual(
      yes.shares.map((x) => [x.seat, x.amount]),
      [
        [0, "4000"],
        [2, "4000"],
        [3, "4000"],
      ],
    );
  }
});
import { validateAction } from "../dist/settlement.js";
test("No early, repeated or redirected settlement. Only a live notice accepts a dispute.", () => {
  const c = {
    matched: true,
    evidence: model,
    until: 200,
    status: "Notice",
    shares: [
      { seat: 0, paid: true },
      { seat: 3, paid: false },
    ],
  };
  assert.throws(() => validateAction(c, 200, "dispute", model));
  assert.throws(() => validateAction(c, 199, "dispute", "00".repeat(32)));
  validateAction(c, 199, "dispute", model);
  assert.throws(() => validateAction(c, 199, "close"));
  validateAction(c, 200, "close");
  for (const status of ["Review", "Notice", "Dispute", "Denied"])
    assert.throws(() => validateAction({ ...c, status }, 201, "collect", "3"));
  const final = { ...c, status: "Final" };
  for (const seat of ["0", "1", "5", "3.0", account])
    assert.throws(() => validateAction(final, 201, "collect", seat));
  validateAction(final, 201, "collect", "3");
});
import { spawnSync } from "node:child_process";
test("Private offline training produces compatible parameters and rejects reused examples", () => {
  const sample = Array.from({ length: 18 }, (_, i) => [
    i + 1,
    9,
    2,
    22,
    40,
    0,
    i >= 9,
  ]);
  const train = (rows) =>
    spawnSync("python3", ["-I", "-B", "python/train.py"], {
      input: JSON.stringify(rows),
      encoding: "utf8",
    });
  const result = train(sample);
  assert.equal(result.status, 0);
  const params = JSON.parse(result.stdout);
  assert.equal(modelId(params), JSON.parse(result.stderr).model);
  assert.deepEqual(JSON.parse(result.stderr).training, [9, 9, 9, 9]);
  assert.equal(
    infer(params, {
      amount: 10,
      remaining: 9,
      approvals: 2,
      ageDays: 22,
      outflowPercent: 40,
      repeat: false,
    }),
    true,
  );
  assert.notEqual(train([...sample, sample[0]]).status, 0);
});
