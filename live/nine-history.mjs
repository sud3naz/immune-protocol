import { run, log, keys, n, r } from "./admin.mjs";
import {
  Operation,
  Asset,
  Memo,
  Networks,
  TransactionBuilder,
  Keypair,
  rpc,
} from "@stellar/stellar-sdk";
import fs from "node:fs";
const entries = [
  98000, 103000, 100000, 96000, 101000, 104000, 99000, 102000, 97000,
];
const to = keys[22].publicKey();
const path = "site/history9.json";
if (!fs.existsSync(path)) {
  const ops = entries.map((a) =>
    Operation.payment({
      destination: to,
      asset: Asset.native(),
      amount: (a / 1e7).toFixed(7),
    }),
  );
  await run("nine-history", ops, true);
  const t = await r.getTransaction(log["nine-history"]);
  if (t.status !== "SUCCESS") throw Error("history");
  fs.writeFileSync(
    path,
    JSON.stringify(
      {
        hash: log["nine-history"],
        source: n.payer,
        to,
        entries,
        ledger: t.ledger,
        envelope: t.envelopeXdr.toXdr("base64"),
      },
      null,
      2,
    ),
  );
}
