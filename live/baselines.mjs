import { submit, evaluate, board } from "./dist/sdk.js";
import { Keypair } from "@stellar/stellar-sdk";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
const sign = (i) =>
  Keypair.fromSecret(
    JSON.parse(fs.readFileSync(process.env.HOME + "/.immune-v4-cli/demo.json"))[
      i
    ],
  );
const models = [
  [
    "Mandate-v1",
    22,
    await evaluate((t) => t.approvals < 2 || t.amount > t.limit || !t.known),
  ],
  [
    "Local-1NN",
    6,
    JSON.parse(execFileSync("python3", ["-B", "python/example.py"])),
  ],
  ["Limit-v1", 7, await evaluate((t) => t.amount > t.limit)],
];
for (const [alias, i, r] of models) {
  const file = "site/models.json",
    log = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {};
  if (!log[alias]) {
    const x = await submit(alias, r.decisions, sign(i));
    console.log(alias, r.score, x.receipt);
    if (x.receipt.score !== r.score) throw Error("score mismatch");
    log[alias] = x;
    fs.writeFileSync(file, JSON.stringify(log, null, 2));
  }
}
console.log(await board());
