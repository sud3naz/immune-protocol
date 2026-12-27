import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { verifyTraces } from "./dist/trace.js";
import { premium } from "./dist/rewards.js";
const load = (name) => JSON.parse(readFileSync("site/" + name + ".json"));
const net = load("net");
test("Live V5 evidence rejects altered source, order, guardian and replay", async () => {
  const data = await premium(net, 3),
    audit = load("p6audit"),
    notes = [0, 2, 3].map((i) => load("p6note" + i));
  assert.equal(await verifyTraces(net, data, audit, notes), true);
  for (const [edit, msg] of [
    [(a, n) => (n[0].decision = false), /Guardian/],
    [(a) => (a.snap.order = 4), /snapshot/],
    [(a) => a.traces[0].result.flows[0]++, /Trace/],
    [(a) => (a.traces[1].engine = "changed"), /Trace/],
  ]) {
    const [a, n] = structuredClone([audit, notes]);
    edit(a, n);
    await assert.rejects(verifyTraces(net, data, a, n), msg);
  }
});
import { verifyLimitVote } from "./dist/replay.js";
test("Signed limit vote also matches pinned model on recomputed V5 inputs", async () => {
  const { evidence } = load("linear-vote");
  const verify = (x) =>
    verifyLimitVote(net, evidence.who, evidence.model, 4, x);
  const proof = await verify(evidence);
  assert.equal(proof.score, 3);
  assert.equal(proof.threshold, 3);
  await assert.rejects(
    verify({ ...evidence, signal: { ...evidence.signal, amount: 1 } }),
    /inputs/,
  );
});
