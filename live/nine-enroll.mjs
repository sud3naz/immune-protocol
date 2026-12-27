import { call, n, v, r, u } from "./admin.mjs";
import { sha } from "./v7/engine.mjs";
import { isolated, home } from "./nine-isolation.mjs";
import { plan } from "./v9/join.mjs";
import { joinHash, planValue } from "./dist/mandate.js";
import c from "./site/nine.json" with { type: "json" };
import h from "./site/history9.json" with { type: "json" };
import fs from "node:fs";
if (c.vault !== "CAGUIXYKTDTN454DXDUTYND47NXV53YAHCTS237JSV4LF6MDQD7SDRIG")
  throw Error("Demo only");
const ids = (k) => [0, 1, 2].map((i) => sha("IMMUNE-LAB-SIMULATED-" + k + i));
const file = "site/plan9.json";
if (!fs.existsSync(file))
  fs.writeFileSync(
    file,
    JSON.stringify(
      {
        recipient: h.to,
        ledger: h.ledger,
        transaction: h.hash,
        samples: h.entries,
        until: Number((await r.getLatestLedger()).closeTime) + 6 * 86400,
        orgs: ids("org"),
        controls: ids("control"),
        hosts: ids("profile"),
      },
      null,
      2,
    ),
  );
const p = plan(JSON.parse(fs.readFileSync(file))),
  hash = await joinHash(n, c, p);
const sigs = [];
for (let i = 0; i < 3; i++) {
  const dir = home(i);
  fs.copyFileSync("site/history9.json", dir + "/history.json");
  fs.copyFileSync(file, dir + "/plan.json");
  const s = JSON.parse(
    await isolated(
      i,
      "v9/consent.mjs",
      [dir + "/key", dir + "/plan.json", dir + "/history.json", hash],
      {
        IMMUNE_HORIZON:
          i === 1
            ? "https://stellar-testnet.gateway.tatum.io"
            : "https://horizon-testnet.stellar.org",
      },
    ),
  );
  if (s.index !== i || s.hash !== hash) throw Error("wrong signature");
  console.log("consent", i, hash);
  sigs.push(v(Buffer.from(s.signature, "hex")));
}
await call(
  "nine-enroll",
  c.vault,
  "enroll",
  planValue(p),
  v(sigs),
  v([u(0), u(1)]),
);
