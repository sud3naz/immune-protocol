import { n, keys, addr, num, call, log, l } from "./admin.mjs";
import { read } from "./dist/core.js";
import { reviewLimit } from "./dist/proof.js";
import { Keypair } from "@stellar/stellar-sdk";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const who = Keypair.fromSecret(
  JSON.parse(readFileSync(process.env.HOME + "/.immune-v4-cli/lab6.json"))[2],
);
assert.equal(
  n.arena,
  "CD4SSW7Y3CFXWVCCW74WXH7OI7RLPASSE5EZNA6YO4LWCB4ML4ZTB4I2",
);
assert.ok(log["admit-" + who.publicKey()]);
if (!log.linearOrder) {
  assert.equal((await read(n, "arena", "policy")).data.next, 4n);
  await call(
    "linearOrder",
    n.arena,
    "queue",
    addr(keys[21].publicKey()),
    num(800000),
  );
}
const get = async () => (await read(n, "arena", "read", l(4))).data;
const o = await get();
assert.equal(o.to, keys[21].publicKey());
assert.equal(o.amount, 800000n);
const seat = o.seats.indexOf(who.publicKey());
console.log({ seat });
assert.ok(seat >= 0);
const signed = await reviewLimit(3, 4, true, who);
writeFileSync("site/linear-vote.json", JSON.stringify(signed, null, 2));
const final = await get();
assert.equal(Buffer.from(final.notes[seat]).toString("hex"), signed.digest);
assert.ok(final.stop & (1 << seat));
console.log(signed.vote);
