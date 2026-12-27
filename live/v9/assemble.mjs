// For a fresh Testnet deployment. Produce invocation arguments only.
import fs from "node:fs";
import { Keypair } from "@stellar/stellar-sdk";
import { net } from "../dist/sdk.js";
import { joinHash, historyLive } from "../dist/mandate.js";
import { bytes, pinnedCode } from "../dist/seven.js";
import { plan, extraSource } from "./join.mjs";
import { review } from "./review.mjs";
import c from "../site/nine.json" with { type: "json" };
const [profile, history, ...files] = process.argv.slice(2);
const load = (f) => JSON.parse(fs.readFileSync(f));
const doc = load(profile),
  p = plan(doc),
  h = load(history);
if (
  !process.env.IMMUNE_DIRECTORY ||
  files.length !== 3 ||
  (await review(c, p)) !== "directory-checked"
)
  throw Error("Use a fresh deployment with vetted operators");
await pinnedCode(c.vault, c.wasm);
await historyLive(net, p, h);
await extraSource(process.env.IMMUNE_HORIZON, h);
const hash = await joinHash(net, c, p);
const signatures = files.map((f, index) => {
  const s = load(f);
  if (
    index !== s.index ||
    s.hash !== hash ||
    !Keypair.fromPublicKey(c.witnesses[index]).verify(
      bytes(hash),
      bytes(s.signature),
    )
  )
    throw Error("Consent mismatch");
  return s.signature;
});
console.log(JSON.stringify({ mandate: doc, signatures, registrars: [0, 1] }));
