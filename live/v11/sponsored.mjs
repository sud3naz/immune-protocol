// Local integration run only, same administrator. No remote relay or shared keys.
import fs from "node:fs";
import os from "node:os";
import assert from "node:assert/strict";
import { Keypair, Contract, nativeToScVal as v } from "@stellar/stellar-sdk";
import { server, addr, read } from "../dist/core.js";
import { net } from "../dist/sdk.js";
import { u, pinnedCode } from "../dist/seven.js";
import { cfg, query } from "../dist/eleven.js";
import { submit11 } from "../dist/tx11.js";
import { weights, sha } from "../v7/engine.mjs";
import { qwen } from "./qwen.mjs";
import { client } from "./client.mjs";
const dir = os.homedir() + "/.immune-v11/",
  path = (n) => dir + n + ".key",
  priv = (n) => Keypair.fromSecret(fs.readFileSync(path(n), "utf8").trim());
const file = "site/sponsored11.json";
const names = ["funded", "tree"];
const ids = Object.fromEntries(
  [...names, "guest"].map((n) => [n, priv(n).publicKey()]),
);
const log = fs.existsSync(file)
  ? JSON.parse(fs.readFileSync(file))
  : { vault: cfg.vault, ids, tx: {} };
assert.equal(log.vault, cfg.vault);
assert.deepEqual(log.ids, ids);
const save = () =>
  fs.writeFileSync(
    file,
    JSON.stringify(
      log,
      (_, v) => (typeof v === "bigint" ? v.toString() : v),
      2,
    ) + "\n",
  );
async function record(label, op) {
  if (!log.tx[label]) {
    const t = await op();
    log.tx[label] = t;
    save();
    console.log(label, t.ledger, t.hash, t.fee, t.receipt);
  }
  return log.tx[label];
}
const api = {};
const write = (n, m, args, tag = m) =>
  record(n + "-" + tag, () => api[n].call(m, { ...args, confirm: true }));
const number = (x) => v(BigInt(x), { type: "i128" }),
  blob = (x) => v(Buffer.from(x, "hex"));
const owner = (name, method, ...args) =>
  record(name, () =>
    submit11(
      priv(method === "assess" ? "book" : "sponsor"),
      new Contract(cfg.vault).call(method, ...args),
      1000000,
    ),
  );
const balances = async () =>
  Object.fromEntries(
    await Promise.all(
      Object.entries({ ...ids, vault: cfg.vault, payee: cfg.payee }).map(
        async ([k, a]) => [
          k,
          String((await read(net, "asset", "balance", addr(a))).data),
        ],
      ),
    ),
  );
async function until(t) {
  while (Number((await server.getLatestLedger()).closeTime) < Number(t))
    await new Promise((r) => setTimeout(r, 2500));
}
await pinnedCode(cfg.vault, cfg.wasm);
const llm = await qwen(dir + "qwen.gguf");
try {
  for (const n of names) api[n] = await client(path(n), path("guest"));
  log.before ??= await balances();
  save();
  const { receipt: attempt } = await write("funded", "begin", {
    model: weights,
  });
  const exam = await api.funded.call("paper", { account: ids.funded });
  const stops = [];
  for (const row of exam.cases) stops.push(await llm.predict(row.note));
  await write("funded", "seal", { attempt, stops });
  const grade = await write("funded", "grade", { attempt });
  assert(Number(grade.receipt.valid) > 0);
  for (const id of [2, 3]) {
    const reference = sha("sponsored11-" + id);
    if (!log.tx["queue" + id])
      assert.equal((await query("policy")).data.next, id);
    const bill = await owner(
      "queue" + id,
      "queue",
      blob(reference),
      number(800000),
      u(id === 2 ? 2 : 6),
    );
    assert.equal(bill.receipt, id);
    const order = await api.funded.call("order", { id });
    assert.equal(order.reference, reference);
    await Promise.all(
      names.map(async (n) => {
        const model =
          n === "funded" ? weights : sha("testnet decision tree v11");
        const stop =
          n === "funded"
            ? await llm.predict(order.text)
            : /\bpaid\b/i.test(order.text) && !/\bunpaid\b/i.test(order.text);
        await write(n, "vote", { id, reference, model, stop }, "vote" + id);
      }),
    );
    await until(order.end);
    const result = await owner("settle" + id, "settle", u(id));
    assert.equal(result.receipt, id === 2 ? 1 : 2);
  }
  log.report = {
    trial: "synthetic duplicate, local fee sponsor",
    amount: "800000",
    prior: log.tx.settle2.hash,
    held: log.tx.settle3.hash,
    payee: cfg.payee,
  };
  save();
  await owner(
    "assessment",
    "assess",
    u(3),
    u(2),
    number(0),
    blob(sha(JSON.stringify(log.report))),
  );
  const b = await api.funded.call("order", { id: 3 });
  assert.equal(b.share, "12000");
  await until(b.review);
  for (const n of names) await write(n, "claim", { id: 3 });
  log.after = await balances();
  save();
  for (const n of names)
    assert.equal(BigInt(log.after[n]) - BigInt(log.before[n]), 12000n);
} finally {
  await Promise.all(Object.values(api).map((c) => c.close()));
  await llm.dispose();
}
