import { call, keys, n, addr, num, u, h, v, wait } from "./admin.mjs";
import { guards } from "./seven-keys.mjs";
import fs from "node:fs";
const conf = JSON.parse(fs.readFileSync("site/nine.json"));
if (
  conf.vault !== "CAGUIXYKTDTN454DXDUTYND47NXV53YAHCTS237JSV4LF6MDQD7SDRIG" ||
  !conf.rewards
)
  throw Error("Check Testnet manifest");
keys.push(...guards);
await call(
  "nine-deposit",
  n.asset,
  "transfer",
  addr(n.payer),
  addr(conf.vault),
  num(1000000),
);
await call(
  "nine-reserve",
  n.asset,
  "transfer",
  addr(n.payer),
  addr(conf.rewards),
  num(100000),
);
for (const [i, k] of guards.entries()) {
  for (
    let j = 0;
    !JSON.parse(fs.readFileSync("site/v7trial.json"))["cert" + i];
    j++
  ) {
    if (j > 240) throw Error("Check certificates");
    await wait(3000);
  }
  const pair = v([u(0), u(1)]);
  await call(
    "nine-seat" + i,
    conf.vault,
    "admit9",
    addr(k.publicKey()),
    u(5),
    h("guardian9-" + i),
    u(i + 1),
    v(i >= 3),
    pair,
    pair,
  );
}
