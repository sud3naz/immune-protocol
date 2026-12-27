import { challenge, seal, unseal, ticket, status } from "./dist/arena.js";
import { Keypair } from "@stellar/stellar-sdk";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
const id = Number(process.argv[2]),
  which = process.argv[3] || "knn";
const key = Keypair.fromSecret(
  JSON.parse(readFileSync(process.env.HOME + "/.immune-v4-cli/players.json"))[
    which === "knn" ? 0 : 1
  ],
);
const file = "site/" + which + id + ".json";
const model = createHash("sha256")
  .update(which === "knn" ? readFileSync("python/blind.py") : "always allow")
  .digest("hex");
while ((await status()).id < id) await wait(1700);
let round = await challenge(id);
const log = existsSync(file)
  ? JSON.parse(readFileSync(file))
  : { id, model, account: key.publicKey() };
if (round.phase === "COMMIT" && !log.seal) {
  const votes =
    which === "knn"
      ? JSON.parse(
          execFileSync("python3", ["-I", "-B", "python/blind.py"], {
            input: JSON.stringify(round.tasks),
          }),
        )
      : Array(20).fill(false);
  log.seal = await seal(id, model, votes, key);
  writeFileSync(file, JSON.stringify(log, null, 2));
  console.log(id, which, "sealed");
}
while (["COMMIT", "AWAIT_KEY"].includes(round.phase)) {
  await wait(3300);
  round = await challenge(id);
}
if (!log.open) {
  log.open = await unseal(id, key);
  writeFileSync(file, JSON.stringify(log, null, 2));
}
console.log(id, which, log.open.receipt);
