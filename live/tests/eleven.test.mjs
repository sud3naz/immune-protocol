import test from "node:test";
import assert from "node:assert/strict";
import { client } from "../v11/client.mjs";
import { sealHash } from "../dist/eleven.js";
import { execFileSync } from "node:child_process";
import t from "../site/trial11.json" with { type: "json" };
test("V11 read only by default", async () => {
  const c = await client();
  try {
    const tools = (await c.tools()).tools.filter((x) =>
      x.name.startsWith("immune_v11_"),
    );
    assert.deepEqual(tools.map((x) => x.name.slice(11)).sort(), [
      "order",
      "paper",
      "status",
    ]);
    assert(tools.every((x) => x.annotations.readOnlyHint));
  } finally {
    await c.close();
  }
});
test("V11 signing requires explicit confirmation and private key", async () => {
  const c = await client("/missing-immune-11/guardian.key");
  try {
    const tools = (await c.tools()).tools.filter(
      (x) => x.name.startsWith("immune_v11_") && !x.annotations?.readOnlyHint,
    );
    assert.equal(tools.length, 5);
    for (const x of tools) assert(x.inputSchema.required.includes("confirm"));
    await assert.rejects(
      c.call("begin", { model: "a".repeat(64), confirm: false }),
      /confirm/,
    );
    await assert.rejects(
      c.call("begin", { model: "a".repeat(64), confirm: true }),
      /ENOENT/,
    );
    await assert.rejects(
      c.call("seal", { attempt: 1, stops: [true], confirm: true }),
      /40/,
    );
  } finally {
    await c.close();
  }
});
test("Commitment binds account, model, answers, salt and attempt", () => {
  const parts = [
    t.ids.tree,
    1,
    "a".repeat(64),
    "00".repeat(40),
    "b".repeat(64),
  ];
  for (const [i, replacement] of [
    t.ids.guest,
    2,
    "b".repeat(64),
    "01".repeat(40),
    "a".repeat(64),
  ].entries()) {
    assert.notEqual(
      sealHash(...parts),
      sealHash(...parts.with(i, replacement)),
    );
  }
});
test("V11 offline receipts and all payouts", () =>
  assert.match(
    execFileSync(process.execPath, ["v11/audit.mjs", "--offline"], {
      encoding: "utf8",
    }),
    /26 tx/,
  ));
test("V11 CLI never starts a write without --confirm", () => {
  for (const cmd of ["init", "qualify", "claim", "vote"]) {
    assert.throws(
      () =>
        execFileSync(process.execPath, ["v11/participant.mjs", cmd], {
          stdio: "pipe",
        }),
      /Testnet writes require --confirm/,
    );
  }
});
