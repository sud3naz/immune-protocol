import { verifyPrior } from "./horizon.mjs";
// Only the guardian holding the selected seat can submit. Each witness JSON line is a public statement.
import fs from "node:fs";
import { net, local } from "../dist/sdk.js";
import { u } from "../dist/seven.js";
import { raw, server, u64 } from "../dist/core.js";
import { nativeToScVal as v, Networks, rpc } from "@stellar/stellar-sdk";
import conf from "../site/eight.json" with { type: "json" };
import { profile, sha } from "../v7/engine.mjs";
import { load8, check8 } from "../dist/eight.js";
import assert from "node:assert/strict";
const [mode, n, s, ...files] = process.argv.slice(2);
assert(
  ["check", "submit"].includes(mode) && files.length === 2,
  "check|submit ORDER SEAT FILE_A FILE_B",
);
const id = Number(n),
  seat = Number(s);
assert(Number.isInteger(seat) && seat >= 0 && seat < 5);
assert(process.env.IMMUNE_BOOK);
const book = JSON.parse(fs.readFileSync(process.env.IMMUNE_BOOK, "utf8"));
const x = await load8(
  net,
  conf,
  id,
  book,
  process.env.IMMUNE_PRIOR_TX,
  mode === "submit",
);
await verifyPrior(x, conf.vault, book);
const member = await x.seatInfo(seat);
const pair = files
  .map((path) => JSON.parse(fs.readFileSync(path, "utf8")))
  .sort((a, b) => a.index - b.index);
assert(pair.every((row) => row.seat === seat));
const stop = pair[0].record.stop;
assert.equal(typeof stop, "boolean");
assert.equal(
  conf.engine,
  sha("IMMUNE8:book+prior+linear-v1+" + profile(false)),
);
const subject = await member.subject(stop);
const checked = await check8(conf, x, seat, pair, stop);
console.log({
  id,
  seat,
  who: member.who,
  to: x.o.to,
  stroops: String(x.o.amount),
  memo: x.memo,
  stop,
  subject,
});
if (mode === "submit") {
  const signer = local();
  assert.equal(signer.publicKey(), member.who);
  assert(
    !member.revoked &&
      !((x.o.clear | x.o.stop) & (1 << seat)) &&
      BigInt((await server.getLatestLedger()).closeTime) < x.o.ready,
  );
  const stamps = v(
    checked.map((t) =>
      v(
        {
          index: u(t.index),
          report: v(Buffer.from(t.report, "hex")),
          signature: v(Buffer.from(t.signature, "hex")),
        },
        {
          type: {
            index: ["symbol", null],
            report: ["symbol", null],
            signature: ["symbol", null],
          },
        },
      ),
    ),
  );
  const tx = raw(
    await server.getAccount(member.who),
    conf.vault,
    "vote8",
    u64(id),
    u(seat),
    v(stop),
    stamps,
  );
  const sim = await server.simulateTransaction(tx);
  assert(
    rpc.Api.isSimulationSuccess(sim) &&
      sim.result &&
      sim.result.auth.every(
        (a) => a.credentials.type === "sorobanCredentialsSourceAccount",
      ),
  );
  const ready = rpc.assembleTransaction(tx, sim).build();
  assert(
    ready.networkPassphrase === Networks.TESTNET && Number(ready.fee) <= 300000,
  );
  ready.sign(signer);
  const sent = await server.sendTransaction(ready);
  assert(["PENDING", "DUPLICATE"].includes(sent.status));
  console.log("Submitted", sent.hash);
  for (let j = 0; j < 35; j++) {
    await new Promise((r) => setTimeout(r, 1800));
    const t = await server.getTransaction(sent.hash);
    if (t.status === "SUCCESS") {
      console.log("Confirmed", t.ledger);
      break;
    }
    assert(t.status === "NOT_FOUND" && j < 34, "Check transaction hash");
  }
}
