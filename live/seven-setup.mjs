import { call, keys, n, addr, num, u, h, v, wait } from "./admin.mjs";
import { guards } from "./seven-keys.mjs";
import fs from "node:fs";
const conf = JSON.parse(fs.readFileSync("site/seven.json"));
if (
  conf.vault !== "CA4G2VPNUQTJMUE3EY6KCU3A6UQ2FAHESWCMUBLJU4F2SOCO2IGDWE3C" ||
  !conf.rewards
)
  throw Error("Check Testnet manifest");
keys.push(...guards);
await call(
  "seven-deposit",
  n.asset,
  "transfer",
  addr(n.payer),
  addr(conf.vault),
  num(1000000),
);
await call(
  "seven-reserve",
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
    "seven-seat" + i,
    conf.vault,
    "admit7",
    addr(k.publicKey()),
    u(5),
    h("guardian7-" + i),
    u(i + 1),
    v(i >= 3),
    pair,
    pair,
  );
}
