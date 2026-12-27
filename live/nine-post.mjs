import { call, n, keys, addr, num, v, l, obj, r } from "./admin.mjs";
import { isolated, home } from "./nine-isolation.mjs";
import c from "./site/nine.json" with { type: "json" };
import fs from "node:fs";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
assert.equal(
  c.vault,
  "CAGUIXYKTDTN454DXDUTYND47NXV53YAHCTS237JSV4LF6MDQD7SDRIG",
);
const file = "site/bills9.json";
if (!fs.existsSync(file)) {
  const until = Number((await r.getLatestLedger()).closeTime) + 6 * 86400;
  fs.writeFileSync(
    file,
    JSON.stringify(
      ["100000", "185000", "100000"].map((amount, i) => ({
        supplier: "DEMO-LABS",
        invoice: "2026-09" + i,
        nonce: randomBytes(32).toString("hex"),
        to: keys[i === 2 ? 21 : 22].publicKey(),
        amount,
        until,
        asset: n.asset,
      })),
      null,
      2,
    ),
  );
}
for (const [i, b] of JSON.parse(fs.readFileSync(file)).entries()) {
  const pair = [];
  for (let j = 0; j < 5; j++) {
    const copy = home(j) + "/bill" + i + ".json";
    fs.writeFileSync(copy, JSON.stringify(b));
    if (j >= 3)
      pair.push(
        JSON.parse(await isolated(j, "v9/books.mjs", [home(j) + "/key", copy])),
      );
  }
  assert.equal(pair[0].ref, pair[1].ref);
  await call(
    "nine-post" + i,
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
}
