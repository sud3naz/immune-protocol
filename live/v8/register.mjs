// Offline cross-check for two separately supplied signatures. Never submits transactions.
import fs from "node:fs";
import c from "../site/eight.json" with { type: "json" };
import n from "../site/net.json" with { type: "json" };
import { reconcile } from "../dist/books.js";
import { bytes } from "../dist/seven.js";
const [b, a, t] = process.argv
  .slice(2)
  .map((path) => JSON.parse(fs.readFileSync(path, "utf8")));
if (!t || a.index !== 0 || t.index !== 1 || a.ref !== t.ref)
  throw Error("Expected ERP and treasury for one reference");
await reconcile(
  c,
  b,
  {
    to: b.to,
    amount: BigInt(b.amount),
    until: BigInt(b.until),
    signatures: [bytes(a.signature), bytes(t.signature)],
  },
  n.asset,
  a.ref,
);
console.log(
  JSON.stringify({
    reference: Buffer.from(a.ref).toString("hex"),
    invoice: {
      to: b.to,
      amount: b.amount,
      until: b.until,
      signatures: [a.signature, t.signature],
    },
  }),
);
