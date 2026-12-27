// Historical reproducibility only. V6 authors submit separately.
import { keys, n, call, obj, v, addr, l, u, num, h } from "./admin.mjs";
import { Keypair } from "@stellar/stellar-sdk";
import { read } from "./dist/core.js";
import { identity, ticket } from "./dist/arena.js";
import fs from "node:fs";
if(n.proof)throw Error('Legacy workflow disabled on the proof-enabled deployment')
const k = Keypair.fromSecret(
  JSON.parse(
    fs.readFileSync(process.env.HOME + "/.immune-v4-cli/players.json"),
  )[0],
);
keys.push(k);
const who = k.publicKey(),
  t = await ticket(2, who);
if (!t?.passed || !(await ticket(1, who))?.passed)
  throw Error("Two passes required");
const pair = v([u(0), u(1)]);
const m = obj({
  key: addr(who),
  model: v(Buffer.from(t.model, "hex")),
  operator: h("graduating-operator"),
  benchmark: h("ignored"),
  family: u(6),
  flow: v(false),
  revoked: v(false),
  expires: l(Math.floor(Date.now() / 1000) + 14 * 86400),
  history: obj({
    caught: u(0),
    allowed: u(0),
    missed: u(0),
    false_alarm: u(0),
    offline_good: u(0),
    offline_bad: u(0),
  }),
});
await call("graduate", n.arena, "promote", m, u(2), pair, pair);
const record = await identity(who);
console.log(record);
if (record.diploma !== 2 || !record.registered) throw Error("No diploma");
// Rotate a synthetic founder only on the isolated demo instance to demonstrate a vacancy.
if (
  n.arena === n.vault ||
  n.arena !== "CD4SSW7Y3CFXWVCCW74WXH7OI7RLPASSE5EZNA6YO4LWCB4ML4ZTB4I2"
)
  throw Error("Wrong vault");
await call(
  "rotateFounder",
  n.arena,
  "revoke",
  addr(keys[18].publicKey()),
  pair,
);
await call(
  "graduateOrder",
  n.arena,
  "queue",
  addr(keys[21].publicKey()),
  num(600000),
);
const order = async () => (await read(n, "arena", "read", l(0))).data;
const o = await order(),
  seat = o.seats.indexOf(who);
if (seat < 0 || o.amount !== 600000n)
  throw Error("No seat or unexpected order");
console.log("seat", seat);
await call("graduateVote", n.arena, "flag", l(0), u(seat), h("limit-exceeded"));
await call("coVote1", n.arena, "flag", l(0), u(0), h("second"));
await call("coVote2", n.arena, "flag", l(0), u(3), h("third"));
const after = await order();
if (!after.held_at || after.done || !(after.stop & (1 << seat)))
  throw Error("Hold not proven");
console.log("Held", Number(after.held_at), after.stop);
