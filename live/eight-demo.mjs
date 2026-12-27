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
import { load8, check8, audit8, pairs8 } from "./dist/eight.js";
import { dir8 } from "./eight-keys.mjs";
import entry from "./site/book8.json" with { type: "json" };
import { journal } from "./dist/books.js";

import c from "./site/eight.json" with { type: "json" };
import fs from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import assert from "node:assert/strict";
const exec = promisify(execFile);
assert.equal(
  c.vault,
  "CD6HQGUJDJ6OPVUH5RQOW6RWPNS36WCQV7CCS2IPCAYQ4C5NHBHAGCTD",
);
keys.push(...guards);
const seats = [0, 1, 3];
const path = "site/eight-records.json";
const records = fs.existsSync(path) ? JSON.parse(fs.readFileSync(path)) : {};
const { ref } = await journal(c.vault, entry);
async function launch(id) {
  const tag = "v8-" + id + "-";
  await call(tag + "queue", c.vault, "request", v(Buffer.from(ref)));
  const x = await load8(n, c, id, entry, log["v8-0-settle"], true);
  assert.equal(x.memo, ref);
  if (!records[id]) {
    const results = await Promise.all(
      [0, 1, 2].map(async (index) => {
        const { stdout } = await exec(
          process.execPath,
          [
            "v8/worker.mjs",
            "attest",
            dir8 + "/" + "abc"[index],
            String(id),
            ...seats.filter((s) => pairs8(s).includes(index)).map(String),
          ],
          {
            timeout: 100000,
            env: {
              ...process.env,
              IMMUNE_BOOK: "site/book8.json",
              IMMUNE_PRIOR_TX: log["v8-0-settle"] || "",
            },
          },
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
    assert.equal(stop, id === 1);
    const verified = await check8(c, x, seat, pair, stop);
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
      "vote8",
      l(id),
      u(seat),
      v(stop),
      stamps,
    );
  }
  return x.o.ready;
}
for (const id of [0, 1]) {
  if (!log["v8-" + id + "-settle"]) {
    const deadline = await launch(id);
    while (BigInt((await r.getLatestLedger()).closeTime) < deadline)
      await wait(2700);
    await call("v8-" + id + "-settle", c.vault, "settle", l(id));
  }
  const audit = await audit8(n, c, entry, id, log, records[id]);
  assert.equal(audit.paid, id === 0);
  console.log(JSON.stringify(audit));
}
