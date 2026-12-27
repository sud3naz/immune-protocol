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
import { guards } from "./seven-keys.mjs";
import { load9, check9, audit9, pairs8 } from "./dist/nine.js";
import { home, isolated } from "./ten-isolation.mjs";
import history from "./site/history10.json" with { type: "json" };
import bills from "./site/bills10.json" with { type: "json" };
import { journal } from "./dist/books.js";

import c from "./site/ten.json" with { type: "json" };
import fs from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import assert from "node:assert/strict";
const exec = promisify(execFile);
assert.equal(
  c.vault,
  "CC6V7EXQMJTB5LIS74WM2AGRXQAJBXCPXLZAD3VWD6A5XKIBCVU34JHC",
);
keys.push(...guards);
const seats = [0, 1, 3];
const path = "site/ten-records.json";
const records = fs.existsSync(path) ? JSON.parse(fs.readFileSync(path)) : {};
async function launch(id) {
  const entry = bills[id];
  const { ref } = await journal(c.vault, entry);
  const tag = "v10-" + id + "-";
  if (!log[tag + "queue"])
    await call(tag + "queue", c.vault, "request", v(Buffer.from(ref)));
  if (mode === "queue") return;
  const x = await load9(n, c, id, entry, history, undefined, true);
  assert.equal(x.memo, ref);
  if (!records[id]) {
    const results = [0, 1, 2].map((i) =>
      fs
        .readFileSync(folder + "/evidence-" + i + "/" + id + ".jsonl", "utf8")
        .trim()
        .split("\n")
        .filter((s) => s.startsWith('{"index":'))
        .map((s) => JSON.parse(s)),
    );
    const rows = {};
    for (const seat of seats)
      rows[seat] = results
        .map((a) => a.find((t) => t.seat === seat))
        .filter(Boolean);
    records[id] = rows;
    fs.writeFileSync(path, JSON.stringify(records, null, 2));
  }
  for (const seat of seats) {
    if (log[tag + "vote" + seat]) continue;
    const pair = records[id][seat],
      stop = pair[0].record.stop;
    assert.equal(stop, id !== 0);
    const verified = await check9(c, x, seat, pair, stop);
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
      "vote10",
      l(id),
      u(seat),
      v(stop),
      stamps,
    );
  }
  return x.o.ready;
}
const [mode, folder, ...args] = process.argv.slice(2);
const deadlines = [];
for (const id of args.map(Number)) {
  if (!log["v10-" + id + "-settle"]) {
    if (!log["v10-" + id + "-vote3"]) deadlines[id] = await launch(id);
    else deadlines[id] = (await load9(n, c, id, bills[id], history)).o.ready;
  }
}
for (const id of args.map(Number)) {
  if (!log["v10-" + id + "-settle"]) {
    if (mode === "queue") continue;
    while (BigInt((await r.getLatestLedger()).closeTime) < deadlines[id])
      await wait(2600);
    await call("v10-" + id + "-settle", c.vault, "settle", l(id));
  }
  const audit = await audit9(n, c, bills[id], history, id, log, records[id]);
  assert.equal(audit.paid, id === 0);
  console.log(JSON.stringify(audit));
}
