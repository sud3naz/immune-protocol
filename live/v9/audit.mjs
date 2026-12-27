import { horizonRead } from "./retry.mjs";
import { net } from "../dist/sdk.js";
import { read, addr } from "../dist/core.js";
import { audit9 } from "../dist/nine.js";
import c from "../site/nine.json" with { type: "json" };
import bills from "../site/bills9.json" with { type: "json" };
import h from "../site/history9.json" with { type: "json" };
import records from "../site/nine-records.json" with { type: "json" };
import log from "../site/receipts.json" with { type: "json" };
import { extraSource } from "./join.mjs";
import { horizonCheck } from "../v8/horizon.mjs";
import assert from "node:assert/strict";
const origin =
  process.env.IMMUNE_HORIZON ?? "https://stellar-testnet.gateway.tatum.io";
await horizonRead(() => extraSource(origin, h));
for (const id of [0, 1, 2]) {
  const x = await audit9(net, c, bills[id], h, id, log, records[id]);
  assert.equal(x.paid, id === 0);
  assert.equal(x.risk.high, id === 1);
  assert.equal(x.risk.changed, id === 2);
  assert.equal(x.risk.budget, false);
  await horizonRead(() =>
    horizonCheck(
      origin,
      x.hash,
      { ledger: x.ledger, order: BigInt(id) },
      c.vault,
      bills[id],
      x.paid,
    ),
  );
  console.log(JSON.stringify(x));
}
for (const key of ["vault", "rewards"])
  console.log(
    key,
    String((await read(net, "asset", "balance", addr(c[key]))).data),
  );
console.log("Two-source replay OK. Local operator fixture only.");
