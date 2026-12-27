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
await run(
  "accounts",
  [0, 1, 3, 4, 16, 17, 18, 19, 20, 21, 22, 6, 7, 8].map((i) =>
    Operation.createAccount({
      destination: keys[i].publicKey(),
      startingBalance: "3",
    }),
  ),
  true,
);
for (const [c, x] of [
  ["vault", 1000000],
  ["rewards", 100000],
])
  await call(
    "fund-" + c,
    n.asset,
    "transfer",
    addr(n.payer),
    addr(n[c]),
    num(x),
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
    "enroll" + i,
    n.vault,
    "enroll",
    m,
    v([u(0), u(1)]),
    v([u(0), u(1)]),
  );
}
await call("queue", n.vault, "queue", addr(keys[21].publicKey()), num(300000));
for (const i of [0, 1, 3])
  await call("flag" + i, n.vault, "flag", l(0), u(i), h("reason" + i));
if (!log.settle) {
  const t = await r.getTransaction(log.queue);
  if (t.status === "SUCCESS")
    await wait(Math.max(0, (Number(t.createdAt) + 305) * 1000 - Date.now()));
  await call("settle", n.vault, "settle", l(0));
}
