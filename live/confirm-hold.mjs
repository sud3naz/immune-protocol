// Submit the historical receipt only if the controlled demo is already held.
import { read, u64 } from "./dist/core.js";
import { n, r, call, l, wait } from "./admin.mjs";
const state = async () => (await read(n, "arena", "read", u64(0))).data;
const o = await state();
if (
  n.arena !== "CD4SSW7Y3CFXWVCCW74WXH7OI7RLPASSE5EZNA6YO4LWCB4ML4ZTB4I2" ||
  o.stop !== 13 ||
  !o.held_at ||
  o.done ||
  o.amount !== 600000n
)
  throw Error("Wrong order");
while (Number((await r.getLatestLedger()).closeTime) < Number(o.ready))
  await wait(3000);
await call("arenaHold", n.arena, "settle", l(0));
const after = await state();
if (!after.attempted_at || after.done) throw Error("Hold not recorded");
console.log(after.attempted_at, after.before, after.done);
