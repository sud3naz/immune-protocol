import { audit9 } from "./src/nine.ts";
import { behavior, rolling } from "./src/mandate.ts";
import { verifyHistory, joinHash } from "./src/mandate.ts";
import { bytes, verifyStatements } from "./src/seven.ts";
import { Keypair } from "@stellar/stellar-sdk";
import { journal, reconcile, checkEnvelope } from "./src/books.ts";
import { xdr } from "@stellar/stellar-sdk";
const read = async (file) => {
  const r = await fetch(file + ".json");
  if (!r.ok) throw Error(file);
  return r.json();
};
export const [n, c, bills, h, records, tx, a] = await Promise.all(
  ["net", "ten", "bills10", "history10", "ten-records", "receipts", "archive10"].map(read),
);

const p = await read("plan10");
export const anchor = {
  ...p,
  until: BigInt(p.until),
  transaction: bytes(p.transaction),
  samples: p.samples.map(BigInt),
  orgs: p.orgs.map(bytes),
  hosts: p.hosts.map(bytes),
  controls: p.controls.map(bytes),
};
verifyHistory(n, anchor, h);
const fingerprint = await joinHash(n, c, anchor);
if (
  a.consents.length !== 3 ||
  a.consents.some((s, i) => !Keypair.fromPublicKey(c.witnesses[i]).verify(bytes(fingerprint), bytes(s)))
)
  throw Error("Enrollment mismatch");
const snapshots = [];
const windowAt = (id) => snapshots[id];
let recent = anchor.samples.slice(),
  total = 0n;
function replay(id) {
  const b = bills[id],
    row = a.rows[id],
    amount = BigInt(b.amount),
    spent = BigInt(row.spent);
  const risk = rolling(anchor, windowAt(id), b.to, amount, spent);
  const paid = !(risk.high || risk.changed || risk.budget);
  if (row.hash !== tx["v10-" + id + "-settle"]) throw Error("Hash mismatch");
  checkEnvelope(
    row.hash,
    { order: BigInt(id), ledger: row.ledger },
    c.vault,
    b,
    paid,
    row.envelope,
    xdr.TransactionMeta.fromXdr(row.meta, "base64"),
  );
  return { risk, paid, row, b, old: behavior(anchor, b.to, amount, spent) };
}
export const cases = [];
for (const [id, b] of bills.entries()) {
  snapshots.push(recent.slice());
  const info = replay(id);
  info.samples = recent.slice();
  info.pairs = [];
  if (Object.keys(records[id]).sort().join() !== "0,1,3") throw Error("Unexpected seats");
  const { ref } = await journal(c.vault, b);
  await reconcile(
    c,
    b,
    {
      to: b.to,
      amount: BigInt(b.amount),
      until: BigInt(b.until),
      signatures: info.row.signatures.map(bytes),
    },
    n.asset,
    ref,
  );
  if (total !== BigInt(info.row.spent)) throw Error("Spend mismatch");
  for (const seat of [0, 1, 3]) {
    const pair = records[id][seat];
    for (const report of pair) {
      const checks = report.record.checks;
      if (
        report.seat !== seat ||
        checks.mandate !== fingerprint ||
        checks.ref !== ref ||
        JSON.stringify(checks.samples) !== JSON.stringify(recent.map(String))
      )
        throw Error("Archive mismatch");
    }
    const statements = await verifyStatements(
      c,
      pair[0].record.subject,
      !info.paid,
      BigInt(b.amount),
      pair,
      undefined,
      !info.paid,
    );
    info.pairs.push({ seat, statements, pair });
  }
  if (info.paid) {
    total += BigInt(b.amount);
    recent.shift();
    recent.push(BigInt(b.amount));
  }
  cases.push(info);
}
export { rolling };
export async function verify(id) {
  const result = await audit9(n, c, bills[id], h, id, tx, records[id]);
  if (
    result.paid !== cases[id].paid ||
    result.ledger !== cases[id].row.ledger ||
    JSON.stringify(result.samples) !== JSON.stringify(windowAt(id).map(String))
  )
    throw Error("Mismatch");
  return result;
}
