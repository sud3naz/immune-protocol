// Two controlled authors, one test applicant. Restricted to these demo rounds.
import { n, r, wait, call, u, v } from "./admin.mjs";
import { execFileSync } from "node:child_process";
import { Keypair } from "@stellar/stellar-sdk";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { commitment, challenge, status, unseal, ticket } from "./dist/arena.js";
import { bind, runPinned, certify } from "./dist/proof.js";
import assert from "node:assert/strict";
const dir = process.env.HOME;
const key = Keypair.fromSecret(
  JSON.parse(readFileSync(dir + "/.immune-v4-cli/lab6.json"))[2],
);
assert.equal(
  n.proof,
  "CCPTFTKRMM5T26LH2RNFXXMYLGN2JH7H2D4NTJL6S4CUJJ3LL3SGRLGD",
);
const path = "site/trial.json",
  tx = existsSync(path)
    ? JSON.parse(readFileSync(path))
    : { account: key.publicKey(), weights: [3, 4, 3, 5, 1, 3] };
const save = (k, x) => {
  tx[k] = x;
  writeFileSync(path, JSON.stringify(tx, null, 2));
  console.log(k, x.hash);
};
if (!tx.bind) save("bind", await bind(3, tx.weights, key));
for (const i of [3, 4]) {
  function go(task, j) {
    const k = task + i + j;
    if (!tx[k])
      save(
        k,
        JSON.parse(
          execFileSync(
            process.execPath,
            ["fixture-author.mjs", task, String(i), String(j), "--fixture"],
            { env: { ...process.env, IMMUNE_DEMO_AUTHOR: "1" } },
          ),
        ),
      );
  }
  for (const j of [0, 1]) go("publish", j);
  const a = [0, 1].map((j) =>
    JSON.parse(
      readFileSync(
        dir +
          "/.immune-guardian/" +
          n.proof +
          "-" +
          i +
          "-source-" +
          j +
          ".json",
      ),
    ),
  );
  const rows = Buffer.from(a[0].rows + a[1].rows, "hex");
  const mask = a[0].label | (a[1].label << 10);
  const secret = dir + "/.immune-v4-cli/trial" + i + ".salt";
  if (!existsSync(secret))
    writeFileSync(secret, randomBytes(32), { mode: 0o600, flag: "wx" });
  const salt = readFileSync(secret),
    digest = commitment(i, rows, mask, salt);
  if ((await status()).id < i)
    await call(
      "start" + i,
      n.arena,
      "start_round",
      u(i),
      v(rows),
      v(digest),
      u(65),
      v([u(0), u(1)]),
    );
  const batch = await challenge(i);
  assert.equal(batch.keyHash, digest.toString("hex"));
  if (!tx["seal" + i]) save("seal" + i, await runPinned(3, i, key));
  while (Number((await r.getLatestLedger()).closeTime) < batch.closes)
    await wait(2400);
  if ((await challenge(i)).phase === "AWAIT_KEY")
    await call("key" + i, n.arena, "open_key", u(i), u(mask), v(salt));
  if (!tx["open" + i]) save("open" + i, await unseal(i, key));
  assert.equal((await ticket(i, key.publicKey())).passed, true);
  for (const j of [0, 1]) go("reveal", j);
}
if (!tx.cert) save("cert", await certify(3, key));
