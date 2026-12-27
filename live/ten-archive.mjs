import { server, read, u64 } from "./dist/core.js";
import { net } from "./dist/sdk.js";
import c from "./site/ten.json" with { type: "json" };
import bills from "./site/bills10.json" with { type: "json" };
import { journal } from "./dist/books.js";
import { nativeToScVal as v } from "@stellar/stellar-sdk";
import { hex } from "./dist/replay.js";
import log from "./site/receipts.json" with { type: "json" };
import fs from "node:fs";
const query = async (m, ...a) =>
  (await read({ ...net, vault: c.vault }, "vault", m, ...a)).data;
const archive = { consents: (await query("consent")).map(hex), rows: [] };
for (const [id, b] of bills.entries()) {
  const hash = log["v10-" + id + "-settle"];
  const t = await server.getTransaction(hash);
  if (t.status !== "SUCCESS") throw Error("Missing settlement");
  const { ref } = await journal(c.vault, b);
  const bill = await query("invoice", v(Buffer.from(ref)));
  const r = await query("assessment", u64(id));
  archive.rows.push({
    hash,
    ledger: t.ledger,
    spent: String(r.spent),
    signatures: bill.signatures.map(hex),
    envelope: t.envelopeXdr.toXdr("base64"),
    meta: t.resultMetaXdr.toXdr("base64"),
  });
}
fs.writeFileSync("site/archive10.json", JSON.stringify(archive, null, 2));
