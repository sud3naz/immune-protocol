// The frozen V5 interface accepts one key commitment. The coordinator learns
// labels. The two source keys stay on their own machines. Never log the bundle.
import { n, call, u, v, r, wait } from "./admin.mjs";
import { source } from "./dist/proof.js";
import { read } from "./dist/core.js";
import { commitment, challenge, status } from "./dist/arena.js";
import { combine } from "./dist/sources.js";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import assert from "node:assert/strict";
const id = Number(process.argv[2]),
  duration = Number(process.argv[3] || 900);
const write = process.argv[4] === "--confirm";
assert.ok(
  Number.isInteger(id) &&
    id > 0 &&
    id < 2 ** 32 &&
    Number.isInteger(duration) &&
    duration >= 60 &&
    duration <= 86400,
);
const [vault, authors] = (await read(n, "proof", "policy")).data;
assert.ok(vault === n.arena && new Set(authors).size === 2);
const halves = JSON.parse(readFileSync(0, "utf8"));
const { rows, mask } = combine(
  n.proof,
  id,
  halves,
  await Promise.all([source(id, 0), source(id, 1)]),
);
const state = await status();
if (!write) {
  console.log("Validated both sources for", id, "current round", state.id);
  process.exit(0);
}
assert.ok(state.locked && [id - 1, id].includes(state.id));
const path =
  process.env.HOME + "/.immune-v4-cli/" + n.proof + "-" + id + ".salt";
if (!existsSync(path) && state.id === id - 1)
  writeFileSync(path, randomBytes(32), { flag: "wx", mode: 0o600 });
const salt = readFileSync(path),
  digest = commitment(id, rows, mask, salt);
if (state.id === id - 1)
  await call(
    "start" + id,
    n.arena,
    "start_round",
    u(id),
    v(rows),
    v(digest),
    u(duration),
    v([u(0), u(1)]),
  );
const batch = await challenge(id);
assert.ok(
  batch.keyHash === digest.toString("hex") &&
    batch.caseHex === rows.toString("hex"),
);
while (Number((await r.getLatestLedger()).closeTime) < batch.closes)
  await wait(4500);
if ((await challenge(id)).phase === "AWAIT_KEY")
  await call("key" + id, n.arena, "open_key", u(id), u(mask), v(salt));
assert.ok((await challenge(id)).verified);
console.log("Key opened. Authors and applicants may now open their records.");
