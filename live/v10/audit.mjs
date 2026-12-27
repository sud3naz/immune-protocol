import { net } from "../dist/sdk.js";
import { audit9 } from "../dist/nine.js";
import { server, read } from "../dist/core.js";
import c from "../site/ten.json" with { type: "json" };
import bills from "../site/bills10.json" with { type: "json" };
import h from "../site/history10.json" with { type: "json" };
import records from "../site/ten-records.json" with { type: "json" };
import tx from "../site/receipts.json" with { type: "json" };
import assert from "node:assert/strict";
const payments = [],
  window = h.entries.map(String);
let spent = 0n;
for (const [id, bill] of bills.entries()) {
  const report = await audit9(net, c, bill, h, id, tx, records[id]);
  assert.deepEqual(report.samples, window);
  assert.equal(report.risk.spent, String(spent));
  const result = await server.getTransaction(report.hash);
  assert.equal(result.status, "SUCCESS");
  if (report.paid) {
    spent += BigInt(bill.amount);
    window.shift();
    window.push(bill.amount);
  }
  payments.push({
    ...report,
    bill,
    date: new Date(result.createdAt * 1000).toISOString().slice(0, 10),
  });
}
const latest = (await read({ ...net, vault: c.vault }, "vault", "window")).data;
assert.deepEqual(latest.map(String), window);
console.log(JSON.stringify(payments, null, 2));
