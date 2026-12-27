import fs from "node:fs";
import c from "../site/nine.json" with { type: "json" };
import { privateKey, plan } from "./join.mjs";
import { vet, challenge } from "./registry.mjs";
import { joinHash } from "../dist/mandate.js";
import { bytes } from "../dist/seven.js";
import { net } from "../dist/sdk.js";
const [cmd, file, arg] = process.argv.slice(2);
const load = (f) => JSON.parse(fs.readFileSync(f));
if (cmd === "prove") {
  const r = load(file),
    k = privateKey(arg);
  if (r.key !== k.publicKey() || !c.witnesses.includes(r.key))
    throw Error("Key mismatch");
  const hash = challenge(c, r);
  console.log(
    JSON.stringify({
      hash,
      signature: Buffer.from(k.sign(bytes(hash))).toString("hex"),
    }),
  );
} else if (cmd === "review") {
  const records = load(file),
    base = load(arg);
  if (
    records.some(
      (r) => !Number.isSafeInteger(base.until) || r.expires < base.until,
    )
  )
    throw Error("Consent too short");
  const approved = { ...base, ...(await vet(c, records)) };
  const fingerprint = await joinHash(net, c, plan(approved));
  console.error("Verify with second registrar and operators", fingerprint);
  console.log(JSON.stringify(approved, null, 2));
} else throw Error("prove OPERATOR KEY | review THREE_RECORDS PLAN");
