import { call, n, v, r, u } from "./admin.mjs";
import { sha } from "./v7/engine.mjs";
import { isolated, home } from "./ten-isolation.mjs";
import { plan } from "./v10/join.mjs";
import { joinHash, planValue } from "./dist/mandate.js";
import c from "./site/ten.json" with { type: "json" };
import h from "./site/history10.json" with { type: "json" };
import fs from "node:fs";
if (c.vault !== "CC6V7EXQMJTB5LIS74WM2AGRXQAJBXCPXLZAD3VWD6A5XKIBCVU34JHC")
  throw Error("Demo only");
const ids = (k) => [0, 1, 2].map((i) => sha("IMMUNE-LAB-SIMULATED-" + k + i));
const file = "site/plan10.json";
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
  const s = JSON.parse(
    fs.readFileSync(process.argv[2] + "/evidence-" + i + "/consent.json"),
  );
  if (s.index !== i || s.hash !== hash) throw Error("wrong signature");
  console.log("consent", i, hash);
  sigs.push(v(Buffer.from(s.signature, "hex")));
}
await call(
  "ten-enroll",
  c.vault,
  "enroll",
  planValue(p),
  v(sigs),
  v([u(0), u(1)]),
);
