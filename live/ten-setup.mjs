import { call, keys, n, addr, num, u, h, v, wait } from "./admin.mjs";
import { guards } from "./seven-keys.mjs";
import fs from "node:fs";
const conf = JSON.parse(fs.readFileSync("site/ten.json"));
if (
  conf.vault !== "CC6V7EXQMJTB5LIS74WM2AGRXQAJBXCPXLZAD3VWD6A5XKIBCVU34JHC" ||
  !conf.rewards
)
  throw Error("Check Testnet manifest");
keys.push(...guards);
await call(
  "ten-deposit",
  n.asset,
  "transfer",
  addr(n.payer),
  addr(conf.vault),
  num(1000000),
);
await call(
  "ten-reserve",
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
    "ten-seat" + i,
    conf.vault,
    "admit10",
    addr(k.publicKey()),
    u(5),
    h("guardian10-" + i),
    u(i + 1),
    v(i >= 3),
    pair,
    pair,
  );
}
