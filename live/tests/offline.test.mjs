import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { offline } from "../offline.mjs";
const file = (name) =>
  JSON.parse(
    readFileSync(new URL("../site/" + name + ".json", import.meta.url)),
  );
test("Archived Testnet data binds exam decisions and both counterfactual scenarios to signed transactions", async () => {
  const data = file("audit-v6"),
    net = file("net");
  assert.equal(await offline(data, net), Object.keys(data.checks).length);
  for (const mutate of [
    (d) => d.weights[0]++,
    (d) => (d.rounds[0].truth ^= 1),
    (d) => (d.checks.bind.envelope = d.checks.cert.envelope),
    (d) => (d.snapshots[1].notes[0].decision = false),
    (d) => (d.snapshots[0].audit.traces[0].result.flows[2] = 200),
  ]) {
    const edited = structuredClone(data);
    mutate(edited);
    await assert.rejects(offline(edited, net));
  }
});
