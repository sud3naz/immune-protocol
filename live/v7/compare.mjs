import { load7, audit7 } from "../dist/seven.js";
import { net } from "../dist/sdk.js";
import c from "../site/seven.json" with { type: "json" };
import d from "../site/seven-records.json" with { type: "json" };
import { server, addr, read } from "../dist/core.js";
const latest = await server.getLatestLedger();
for (const id of [0, 1]) {
  const x = await load7(net, c, id);
  const a = await audit7(net, c, id, d[id]);
  console.log({
    id,
    ready: Number(x.o.ready) - Number(latest.closeTime),
    memo: a.memo,
    amount: a.amount,
    paid: a.paid,
    stop: x.o.stop,
    clear: x.o.clear,
    signatures: 2 * a.seats.filter((s) => s.cast).length,
  });
}
for (const account of [c.vault, c.rewards])
  console.log(
    account,
    String((await read(net, "asset", "balance", addr(account))).data),
  );
