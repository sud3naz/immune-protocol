// Operator only. Queue a synthetic Testnet request. Never calls settle or review.
import { call, keys, n, addr, num } from "./admin.mjs";
import { vault } from "./dist/sdk.js";
const last = await vault();
if (last && last.ready * 1000 > Date.now()) {
  console.log("Open", last.id);
} else {
  const id = (last?.id ?? -1) + 1;
  await call(
    "round" + id,
    n.vault,
    "queue",
    addr(keys[21].publicKey()),
    num(600000),
  );
  console.log(await vault(id));
}
