// Isolated Arena operator demonstration. A single signed model vote, no settlement.
import { call, n, addr, num, keys } from "./admin.mjs";
import { payment, review } from "./dist/arena.js";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { Keypair } from "@stellar/stellar-sdk";
if (n.arena !== "CD4SSW7Y3CFXWVCCW74WXH7OI7RLPASSE5EZNA6YO4LWCB4ML4ZTB4I2")
  throw Error("Wrong demo");
const signer = Keypair.fromSecret(
  JSON.parse(
    fs.readFileSync(process.env.HOME + "/.immune-v4-cli/players.json"),
  )[0],
);
const model = createHash("sha256")
  .update(fs.readFileSync("python/blind.py"))
  .digest("hex");
await call(
  "inferenceOrder",
  n.arena,
  "queue",
  addr(keys[21].publicKey()),
  num(700000),
);
function infer(o) {
  // Public amount and configured treasury limit. Other signals are neutral demo assumptions.
  const input = [
    {
      amount: Number(o.amount) / 10000,
      remaining: 50,
      approvals: 2,
      ageDays: 30,
      outflowPercent: 0,
      repeat: false,
    },
  ];
  return JSON.parse(
    execFileSync("python3", ["-I", "-B", "python/blind.py"], {
      input: JSON.stringify(input),
    }),
  )[0];
}
const before = await payment(1);
if (before.amount !== "700000" || before.stop || before.clear)
  throw Error("Unexpected request");
const dry = await review(1, model, infer, false, signer);
if (!dry.stop) throw Error("Unexpected model output");
const vote = await review(1, model, infer, true, signer),
  after = await payment(1);
if (after.stop !== 1 << vote.seat || after.heldAt || after.done)
  throw Error("One vote must not hold");
fs.writeFileSync(
  "site/inference.json",
  JSON.stringify({ model, before, vote, after }, null, 2),
);
console.log(vote);
