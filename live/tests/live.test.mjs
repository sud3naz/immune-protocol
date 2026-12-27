import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import {
  tasks,
  preview,
  evaluate,
  board,
  chat,
  opinion,
  vault,
  watch,
  submit,
} from "../dist/sdk.js";
import { observe } from "../dist/observer.js";
import { execFileSync } from "node:child_process";
const ideal = Array.from({ length: 20 }, (_, i) => Boolean(633434 & (1 << i)));
test("Testnet batch, parity and invalid model output", async () => {
  const t = await tasks();
  assert.equal(preview(t, ideal).score, 9166);
  assert.throws(() => preview(t, ["bad", ...ideal.slice(1)]));
  assert.throws(() => submit("x", []));
  assert.throws(() => watch(-1, true));
  assert.throws(() => submit("bad name", ideal));
  assert.equal((await evaluate((t) => t.amount > t.limit)).score, 6249);
  await assert.rejects(observe(0));
  const rows = (await board()).data;
  assert.ok(rows.length >= 3 && rows.length <= 12);
  rows.forEach((x, i) => {
    assert.equal(
      preview(
        t,
        ideal.map((_, i) => !!(x.mask & (1 << i))),
      ).score,
      x.score,
    );
    if (i) assert.ok(x.score <= rows[i - 1].score);
  });
});
test("OpenAI-compatible local HTTP adapter accepts only a complete boolean vector", async () => {
  let valid = true;
  const server = createServer((req, res) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => {
      const body = JSON.parse(data);
      assert.equal(req.url, "/v1/chat/completions");
      assert.equal(JSON.parse(body.messages[1].content).length, 20);
      assert.equal(req.headers.authorization, "Bearer fixture");
      res.end(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({ stops: valid ? ideal : [1] }),
              },
            },
          ],
        }),
      );
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    const url = "http://127.0.0.1:" + server.address().port + "/v1";
    assert.equal((await chat("local", url, "fixture")).score, 9166);
    valid = false;
    await assert.rejects(chat("local", url, "fixture"), /Invalid model/);
    await assert.rejects(chat("x", "http://example.org/v1"));
  } finally {
    server.close();
  }
});
for (const flag of ["0", "1"])
  test("MCP stdio opt-in " + flag, async () => {
    const c = new Client({ name: "test", version: "1.0" });
    await c.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ["dist/mcp.js"],
        env: {
          IMMUNE_ALLOW_SUBMIT: flag,
          IMMUNE_ALLOW_PROOF: flag,
          IMMUNE_ALLOW_ARENA: flag === "1" ? "0" : "1",
        },
      }),
    );
    try {
      const names = (await c.listTools()).tools.map((t) => t.name);
      assert.equal(names.includes("immune_submit"), flag === "1");
      assert.ok(names.includes("immune_verify_v7"));
      assert.ok(names.includes("immune_reconcile_v8"));
      assert.ok(names.includes("immune_memory_v10"));
      assert.equal(names.includes("immune_watch"), flag === "1");
      const call = async (name, args = {}) =>
        JSON.parse(
          (await c.callTool({ name, arguments: args })).content[0].text,
        );
      if (flag === "0") {
        const decision = await call("immune_verify_v7", { id: 0 });
        assert.equal(decision.seats.filter((s) => s.cast && s.stop).length, 3);
        assert.equal(decision.tee, false);
        const repeated = await call("immune_reconcile_v8", { id: 1 });
        assert.equal(repeated.paid, false);
        assert.equal(repeated.previous, 0);
        const behavior = await call("immune_behavior_v9", { id: 2 });
        assert.equal(behavior.risk.changed, true);
        assert.equal(behavior.paid, false);
      }
      assert.equal(names.includes("immune_seal"), flag === "0");
      assert.equal(names.includes("immune_unseal"), flag === "0");
      assert.equal(names.includes("immune_review"), false);
      for (const key of ["bind", "certify", "run_pinned"])
        assert.equal(names.includes("immune_" + key), flag === "1");
      for (const key of [
        "certificate",
        "verify",
        "source",
        "weights",
        "premium",
        "builds",
      ])
        assert.ok(names.includes("immune_" + key));
      assert.equal(
        (await call("immune_source", { id: 3, index: 0 })).rows.length,
        120,
      );
      assert.equal(
        (await call("immune_premium", { id: 2 })).status,
        "Ineligible",
      );
      assert.equal((await call("immune_arena")).locked, true);
      assert.equal((await call("immune_challenge", { id: 1 })).verified, true);
      assert.equal((await call("immune_tasks")).tasks.length, 20);
      assert.equal(
        (await call("immune_preview", { stops: ideal })).score,
        9166,
      );
      assert.equal((await call("immune_vault", { id: 0 })).stopMask, 11);
      assert.ok((await call("immune_leaderboard")).data.length);
    } finally {
      await c.close();
    }
  });
test("Python SDK example", () => {
  const r = JSON.parse(execFileSync("python3", ["-B", "python/example.py"]));
  assert.deepEqual([r.caught, r.falseAlarm, r.score], [9, 0, 8749]);
});
test("Testnet shadow record does not supply a vault vote", async () => {
  const account = "GCR4XUWSEB76755UTUWVMSHLRUJGVP2VDA7ZNI4U7FTKIN74UTO3CUNX";
  assert.deepEqual((await opinion(account, 1)).data, [true, 6463478]);
  const o = await vault(1);
  assert.deepEqual([o.stopMask, o.clearMask, o.done], [0, 0, false]);
  const held = await vault(0);
  assert.equal(held.attemptLedger, 6463516);
  assert.equal(held.done, false);
});
import { challenge, ticket, identity, payment } from "../dist/arena.js";
import { verifyScope, argumentsFor } from "../dist/admission.js";
import { net } from "../dist/sdk.js";
import { Address } from "@stellar/stellar-sdk";
const who = "GBWSCYTIYXOCUNUOVJFQ3K366YCOGOBMYAEGVZKV4HSBT2Y4QBUGF5FH";
test("Testnet Arena, completed pairs, enrollment, quorum and single model vote", async () => {
  const g = await identity(who);
  assert.ok(g.registered && g.diploma === 2);
  for (const id of [1, 2]) {
    const r = await challenge(id),
      t = await ticket(id, who);
    assert.ok(r.verified && t.passed && t.model === g.model);
    assert.deepEqual([r.tasks.length, t.tp, t.tn], [20, 9, 9]);
  }
  const a = await payment(0),
    b = await payment(1);
  assert.ok(a.heldAt && !a.done && a.stop === 13);
  assert.ok(b.seats[2] === who && b.stop === 4 && !b.heldAt);
});
test("Candidate consent binds the role, term, roster and target and excludes subcalls", () => {
  const p = {
    account: who,
    round: 2,
    operator: "ab".repeat(32),
    model: "cd".repeat(32),
    flow: true,
    family: 1,
    expires: 1800000000,
  };
  const sc = (x) => Address.fromString(x).toScAddress();
  const f = {
    contractAddress: sc(net.arena),
    functionName: "promote",
    args: argumentsFor(p),
  };
  const entry = {
    rootInvocation: { subInvocations: [], function: { contractFn: f } },
    credentials: { addressV2: { address: sc(who) } },
  };
  verifyScope(entry, p);
  for (const delta of [
    { flow: false },
    { family: 2 },
    { expires: p.expires + 1 },
    { round: 3 },
    { model: p.operator },
    { account: net.payer },
  ])
    assert.throws(() => verifyScope(entry, { ...p, ...delta }));
  entry.rootInvocation.subInvocations.push({});
  assert.throws(() => verifyScope(entry, p));
  entry.rootInvocation.subInvocations = [];
  f.contractAddress = sc(net.vault);
  assert.throws(() => verifyScope(entry, p));
});
