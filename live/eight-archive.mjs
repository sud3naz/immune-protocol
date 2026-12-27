// Public evidence export. No keys. Archive the raw Testnet envelopes while available.
import { server } from "./dist/core.js";
import fs from "node:fs";
import tx from "./site/receipts.json" with { type: "json" };
const rows = [];
for (const id of [0, 1]) {
  const hash = tx["v8-" + id + "-settle"];
  const t = await server.getTransaction(hash);
  if (t.status !== "SUCCESS") throw Error("Cannot archive");
  rows.push({
    id,
    hash,
    ledger: t.ledger,
    envelope: t.envelopeXdr.toXdr("base64"),
    meta: t.resultMetaXdr.toXdr("base64"),
  });
}
fs.writeFileSync("site/archive8.json", JSON.stringify(rows, null, 2));
