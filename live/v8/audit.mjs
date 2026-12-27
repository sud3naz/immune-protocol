import { horizonCheck } from "./horizon.mjs";
import { audit8 } from "../dist/eight.js";
import { net } from "../dist/sdk.js";
import c from "../site/eight.json" with { type: "json" };
import entry from "../site/book8.json" with { type: "json" };
import records from "../site/eight-records.json" with { type: "json" };
import log from "../site/receipts.json" with { type: "json" };
import { addr, read } from "../dist/core.js";
import assert from "node:assert/strict";
for (const id of [0, 1]) {
  const result = await audit8(net, c, entry, id, log, records[id]);
  assert.equal(result.paid, id === 0);
  assert.equal(result.previous, id === 0 ? null : 0);
  const origin = process.env.IMMUNE_SECOND_HORIZON;
  if (origin !== undefined) {
    await horizonCheck(
      origin,
      result.hash,
      { order: BigInt(id), ledger: result.ledger },
      c.vault,
      entry,
      result.paid,
    );
    console.log(
      "Horizon settlement cross-check OK",
      id,
      new URL(origin).hostname,
    );
  }
  console.log(JSON.stringify(result));
}
for (const a of [c.vault, c.rewards])
  console.log(
    "Testnet balance",
    a,
    String((await read(net, "asset", "balance", addr(a))).data),
  );
