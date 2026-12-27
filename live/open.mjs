import { call, keys, n, addr, num } from "./admin.mjs";
await call(
  "observeQueue",
  n.vault,
  "queue",
  addr(keys[21].publicKey()),
  num(600000),
);
