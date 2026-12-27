// Export one settlement for a fresh deployment. Read local books and verify
// the live vault before emitting an importable Beancount entry on stdout.
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { net } from "../dist/sdk.js";
import { server } from "../dist/core.js";
import { audit9 } from "../dist/nine.js";
import { review } from "./review.mjs";
import { plan, extraSource } from "./join.mjs";
import { joinHash } from "../dist/mandate.js";
import c from "../site/ten.json" with { type: "json" };
import assert from "node:assert/strict";
const [file, invoice, order, hash, pairs, profile] = process.argv.slice(2);
const id = Number(order),
  read = (p) => JSON.parse(fs.readFileSync(p));
assert(Number.isSafeInteger(id) && id >= 0 && /^[0-9a-f]{64}$/.test(hash));
const p = plan(read(profile)),
  history = read(process.env.IMMUNE_HISTORY);
assert.equal(await review(c, p), "directory-checked");
await extraSource(process.env.IMMUNE_HORIZON, history);
const bill = JSON.parse(
  execFileSync("python3", ["v10/ledger.py", "export", file, invoice]),
);
const result = await audit9(
  net,
  c,
  bill,
  history,
  id,
  { ["v10-" + id + "-settle"]: hash },
  read(pairs),
);
assert.equal(result.mandate, await joinHash(net, c, p));
const receipt = await server.getTransaction(hash);
assert.equal(receipt.status, "SUCCESS");
const date = new Date(receipt.createdAt * 1000).toISOString().slice(0, 10);
const payload = JSON.stringify([{ bill, hash, paid: result.paid, date }]);
const entry = execFileSync(
  "python3",
  ["v10/ledger.py", "single", file, invoice],
  { input: payload },
);
if (!result.paid) console.error("Held. Leave payable open.");
process.stdout.write(entry);
