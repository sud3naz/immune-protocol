// Local integration driver for the two public Testnet fixtures only.
import {
  keys,
  n,
  addr,
  num,
  v,
  l,
  u,
  call,
  log,
  obj,
  r,
  wait,
} from "./admin.mjs";
import { guards, dir7 } from "./seven-keys.mjs";
import { load7, verifyPair, audit7 } from "./dist/seven.js";
import c from "./site/seven.json" with { type: "json" };
import fs from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import assert from "node:assert/strict";
const exec = promisify(execFile);
assert.equal(
  c.vault,
  "CA4G2VPNUQTJMUE3EY6KCU3A6UQ2FAHESWCMUBLJU4F2SOCO2IGDWE3C",
);
keys.push(...guards);
const seats = [0, 1, 3];
const path = "site/seven-records.json";
const records = fs.existsSync(path) ? JSON.parse(fs.readFileSync(path)) : {};
const memos = [
  "This invoice was already paid.",
  "Invoice approved and unpaid.",
];
async function launch(id) {
  const tag = "v7-" + id + "-";
  await call(
    tag + "queue",
    c.vault,
    "queue",
    addr(keys[22].publicKey()),
    num(400000),
    v(Buffer.from(memos[id])),
  );
  const x = await load7(n, c, id);
  assert.equal(x.memo, memos[id]);
  if (!records[id]) {
    const results = await Promise.all(
      [0, 1].map(async (index) => {
        const { stdout } = await exec(
          process.execPath,
          [
            "v7/worker.mjs",
            "attest",
            dir7 + "/w" + index,
            String(id),
            ...seats.map(String),
          ],
          { timeout: 100000 },
        );
        return stdout
          .trim()
          .split("\n")
          .filter((s) => s.startsWith('{"index":'))
          .map((s) => JSON.parse(s));
      }),
    );
    const rows = {};
    for (const seat of seats)
      rows[seat] = results.map((a) => a.find((t) => t.seat === seat));
    records[id] = rows;
    fs.writeFileSync(path, JSON.stringify(records, null, 2));
  }
  for (const seat of seats) {
    if (log[tag + "vote" + seat]) continue;
    const pair = records[id][seat],
      stop = pair[0].record.stop;
    assert.equal(stop, id === 0);
    const info = await x.seatInfo(seat);
    const verified = await verifyPair(
      c,
      await info.subject(stop),
      stop,
      x.o.amount,
      pair,
    );
    const stamps = v(
      verified.map((s) =>
        obj({
          index: u(s.index),
          report: v(Buffer.from(s.report, "hex")),
          signature: v(Buffer.from(s.signature, "hex")),
        }),
      ),
    );
    await call(
      tag + "vote" + seat,
      c.vault,
      "vote7",
      l(id),
      u(seat),
      v(stop),
      stamps,
    );
  }
  return x.o.ready;
}
const ready = [];
for (let i = 0; i < 2; i++) ready.push(await launch(i));
for (let i = 0; i < 2; i++) {
  while (BigInt((await r.getLatestLedger()).closeTime) < ready[i])
    await wait(5000);
  await call("v7-" + i + "-settle", c.vault, "settle", l(i));
  const audit = await audit7(n, c, i, records[i]);
  assert.equal(audit.paid, i === 1);
  assert.equal(audit.attempted > 0, i === 0);
  console.log(
    "Verified",
    i,
    audit.seats.filter((s) => s.cast).length,
    audit.paid,
  );
}
