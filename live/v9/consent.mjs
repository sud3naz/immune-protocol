import { review } from "./review.mjs";
import fs from "node:fs";
import { Keypair, Networks } from "@stellar/stellar-sdk";
import { net } from "../dist/sdk.js";
import { bytes, pinnedCode } from "../dist/seven.js";
import { server, read } from "../dist/core.js";
import { joinHash, historyLive } from "../dist/mandate.js";
import { engine, plan, extraSource, privateKey } from "./join.mjs";
import { hex } from "../dist/replay.js";
import c from "../site/nine.json" with { type: "json" };
const [file, mandate, history, expected] = process.argv.slice(2);
const key = privateKey(file),
  index = c.witnesses.indexOf(key.publicKey());
const load = (p) => JSON.parse(fs.readFileSync(p));
const p = plan(load(mandate)),
  h = load(history);
if (
  index < 0 ||
  engine !== c.engine ||
  (await server.getNetwork()).passphrase !== Networks.TESTNET
)
  throw Error("Unregistered or incorrect network");
const hash = await joinHash(net, c, p);
if (expected !== hash) throw Error("Compare the approved policy fingerprint");
await review(c, p);
await pinnedCode(c.vault, c.wasm);
const q = async (m) =>
  (await read({ ...net, vault: c.vault }, "vault", m)).data;
const [g, policy] = await Promise.all([q("gate"), q("policy")]);
if (
  policy.owner !== net.payer ||
  policy.asset !== net.asset ||
  g.proof !== net.proof ||
  hex(g.engine) !== engine ||
  g.tee ||
  ["witnesses", "books"].some((k) =>
    g[k].some(
      (x, i) => hex(x) !== hex(Keypair.fromPublicKey(c[k][i]).rawPublicKey()),
    ),
  )
)
  throw Error("Unbound policy");
await historyLive(net, p, h);
await extraSource(process.env.IMMUNE_HORIZON, h);
const lock = file + ".join." + c.vault;
if (!fs.existsSync(lock))
  fs.writeFileSync(lock, hash, { flag: "wx", mode: 0o600 });
if (fs.readFileSync(lock, "utf8") !== hash)
  throw Error("Conflicting enrollment");
console.log(
  JSON.stringify({
    index,
    hash,
    signature: Buffer.from(key.sign(bytes(hash))).toString("hex"),
  }),
);
