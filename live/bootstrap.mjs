import {
  call,
  run,
  keys,
  n,
  addr,
  num,
  u,
  l,
  obj,
  h,
  log,
  v,
  r,
  wait,
} from "./admin.mjs";
import { Operation } from "@stellar/stellar-sdk";
await call(
  "arenaFund",
  n.asset,
  "transfer",
  addr(n.payer),
  addr(n.arena),
  num(1000000),
);
for (let i = 0; i < 5; i++) {
  const m = obj({
    key: addr(keys[i + 16].publicKey()),
    model: h("model" + i),
    operator: h("op" + i),
    benchmark: h("bench" + i),
    family: u(i + 1),
    flow: v(i >= 3),
    revoked: v(false),
    expires: l(Math.floor(Date.now() / 1000) + 70 * 86400),
    history: obj({
      caught: u(18),
      allowed: u(18),
      missed: u(2),
      false_alarm: u(2),
      offline_good: u(0),
      offline_bad: u(0),
    }),
  });
  await call(
    "founder" + i,
    n.arena,
    "enroll",
    m,
    v([u(0), u(1)]),
    v([u(0), u(1)]),
  );
}
await call("arenaLock", n.arena, "lock_arena");
