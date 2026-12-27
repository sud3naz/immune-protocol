import { call, keys, n, addr, num, v, l, obj, log, r } from "./admin.mjs";
import c from "./site/eight.json" with { type: "json" };
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { dir8 } from "./eight-keys.mjs";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
const file = "site/book8.json";
if (!fs.existsSync(file)) {
  const book = {
    supplier: "DEMO-LABS",
    invoice: "2026-0042",
    nonce: randomBytes(32).toString("hex"),
    to: keys[22].publicKey(),
    amount: "400000",
    until: Number((await r.getLatestLedger()).closeTime) + 6 * 86400,
    asset: n.asset,
  };
  fs.writeFileSync(file, JSON.stringify(book, null, 2));
}
const b = JSON.parse(fs.readFileSync(file));
const pair = ["erp", "treasury"].map((name) =>
  JSON.parse(
    execFileSync(process.execPath, ["v8/books.mjs", dir8 + "/" + name, file], {
      encoding: "utf8",
    }),
  ),
);
assert.equal(pair[0].ref, pair[1].ref);
assert.equal(
  c.vault,
  "CD6HQGUJDJ6OPVUH5RQOW6RWPNS36WCQV7CCS2IPCAYQ4C5NHBHAGCTD",
);
await call(
  "eight-post",
  c.vault,
  "post",
  v(Buffer.from(pair[0].ref)),
  obj({
    to: addr(b.to),
    amount: num(b.amount),
    until: l(b.until),
    signatures: v(pair.map((x) => v(Buffer.from(x.signature, "hex")))),
  }),
);
