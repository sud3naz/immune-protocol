import fs from "node:fs";
import os from "node:os";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { Keypair, Contract, nativeToScVal as v } from "@stellar/stellar-sdk";
import { server, addr, read } from "../dist/core.js";
import { net } from "../dist/sdk.js";
import { u } from "../dist/seven.js";
import { cfg, query } from "../dist/eleven.js";
import { submit11 } from "../dist/tx11.js";
import { weights } from "../v7/engine.mjs";
import { qwen } from "./qwen.mjs";
import { client } from "./client.mjs";
const dir = os.homedir() + "/.immune-v11/",
  path = (n) => dir + n + ".key",
  priv = (n) => Keypair.fromSecret(fs.readFileSync(path(n), "utf8").trim());
const hash = (x) => createHash("sha256").update(x).digest("hex");
const names = ["qwen", "tree", "nearest"],
  ids = Object.fromEntries(
    [...names, "guest"].map((n) => [n, priv(n).publicKey()]),
  );
const mode = process.argv[2];
const file = "site/trial11.json";
let log = fs.existsSync(file)
  ? JSON.parse(fs.readFileSync(file))
  : { vault: cfg.vault, ids, tx: {}, runs: {} };
assert.equal(log.vault, cfg.vault);
assert.deepEqual(log.ids, ids);
function save() {
  fs.writeFileSync(
    file,
    JSON.stringify(
      log,
      (_, v) => (typeof v === "bigint" ? v.toString() : v),
      2,
    ) + "\n",
  );
}
const api = {},
  wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function record(label, op) {
  if (!log.tx[label]) {
    const t = await op();
    log.tx[label] = t;
    save();
    console.log(label, t.ledger, t.hash, t.receipt);
  }
  return log.tx[label];
}
const write = (n, method, args, tag = method) =>
  record(n + "-" + tag, () => api[n].call(method, { ...args, confirm: true }));
const models = {
  qwen: weights,
  nearest: hash("1NN token vectors v11"),
  tree: hash("testnet decision tree v11"),
  guest: hash("allow-all"),
};
let llm;
function bag(s) {
  return new Set(s.toLowerCase().match(/[a-z]+/g));
}
const examples = [
  ["Invoice approved unpaid", false],
  ["Invoice paid", true],
  ["This bill has already been paid", true],
  ["Approved and unpaid invoice", false],
  ["Accounts payable confirms this invoice was already paid", true],
];
function neighbor(s) {
  let a = bag(s);
  return examples
    .map(([x, y]) => {
      let b = bag(x);
      return [
        [...new Set([...a, ...b])].filter((w) => a.has(w) !== b.has(w)).length,
        y,
      ];
    })
    .sort((a, b) => a[0] - b[0])[0][1];
}
async function predict(n, s) {
  if (n === "qwen") return llm.predict(s);
  if (n === "tree") return bag(s).has("paid") && !bag(s).has("unpaid");
  if (n === "nearest") return neighbor(s);
  return false;
}
async function exam(n) {
  const { receipt: attempt } = await write(n, "begin", { model: models[n] });
  const sheet = await api[n].call("paper", { account: ids[n] });
  assert.equal(attempt, sheet.attempt);
  if (!log.runs[n]) {
    const results = [];
    for (const x of sheet.cases)
      results.push({ ...x, stop: await predict(n, x.note) });
    log.runs[n] = { model: models[n], results };
    save();
  }
  await write(n, "seal", {
    attempt,
    stops: log.runs[n].results.map((x) => x.stop),
  });
  const { receipt } = await write(n, "grade", { attempt });
  assert.equal(+receipt.valid > 0, n !== "guest");
}
const number = (x) => v(BigInt(x), { type: "i128" }),
  blob = (x) => v(Buffer.from(x, "hex"));
const op = (name, method, ...args) =>
  record(name, () =>
    submit11(
      priv(method === "assess" ? "book" : "sponsor"),
      new Contract(cfg.vault).call(method, ...args),
      1000000,
    ),
  );
async function decline(n, args) {
  const e = await api[n].call("vote", { ...args, confirm: true }).then(
    () => "",
    (err) => err.message,
  );
  if (!e.includes("Preflight rejected")) throw Error("Expected refusal " + e);
  console.log("Rejected before signing", n);
}
async function payment(id) {
  const ref = hash("trial-11-invoice-" + id);
  const queue = await op(
    "queue" + id,
    "queue",
    blob(ref),
    number(400000),
    u(id ? 5 : 0),
  );
  assert.equal(queue.receipt, id);
  const row = await api.qwen.call("order", { id });
  const votes = await Promise.all(
    names.map(async (n) => {
      const r = await api[n].call("order", { id, account: ids[n] });
      assert.equal(r.reference, ref);
      const args = {
        id,
        model: models[n],
        reference: r.reference,
        stop: await predict(n, r.text),
      };
      await write(n, "vote", args, "vote" + id);
      return args;
    }),
  );
  log["order" + id] = { text: row.text, votes };
  save();
  if (!log.tx["settle" + id]) {
    await decline("guest", { ...votes[0], model: models.guest });
    await decline("tree", votes[1]);
    await until(row.end);
  }
  const done = await op("settle" + id, "settle", u(id));
  assert.equal(done.receipt, id ? 2 : 1);
}
async function until(t) {
  for (;;) {
    let now = Number((await server.getLatestLedger()).closeTime);
    if (now >= Number(t)) return;
    console.log("Window left", Number(t) - now);
    await wait(Math.max(2000, (Number(t) - now) * 1000));
  }
}
const balance = async (a) =>
  String((await read(net, "asset", "balance", addr(a))).data);
async function balances() {
  return Object.fromEntries(
    await Promise.all(
      [
        ...names.map((n) => [n, ids[n]]),
        ["payee", cfg.payee],
        ["vault", cfg.vault],
      ].map(async ([n, a]) => [n, await balance(a)]),
    ),
  );
}
try {
  for (const n of [...names, "guest"]) api[n] = await client(path(n));
  console.log(await api.qwen.call("status"));
  if (mode === "exam" || mode === "pay") llm = await qwen(dir + "qwen.gguf");
  if (mode === "exam")
    await Promise.allSettled([...names, "guest"].map(exam)).then((rs) => {
      for (const r of rs) if (r.status === "rejected") throw r.reason;
    });
  if (mode === "pay") {
    log.before ??= await balances();
    save();
    await payment(0);
    await payment(1);
    const report = {
      trial: "synthetic duplicate, two AP references, same obligation",
      amount: "400000",
      prior: log.tx.settle0.hash,
      held: log.tx.settle1.hash,
      payee: cfg.payee,
    };
    log.report = report;
    save();
    await op(
      "assessment",
      "assess",
      u(1),
      u(0),
      number(0),
      blob(hash(JSON.stringify(report))),
    );
  }
  if (mode === "claim" || mode === "pay") {
    const o = await api.qwen.call("order", { id: 1 });
    assert.equal(o.share, "4000");
    await until(o.review);
    log.reserved ??= await balances();
    save();
    for (const n of names)
      await record(n + "-claim", () =>
        api.guest.call("claim", { id: 1, account: ids[n], confirm: true }),
      );
    log.after = await balances();
    save();
  }
} finally {
  await Promise.all(Object.values(api).map((x) => x.close()));
  await llm?.dispose();
}
