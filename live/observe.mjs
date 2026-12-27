import { vault, watch, opinion, net } from "./dist/sdk.js";
import fs from "node:fs";
import { Keypair } from "@stellar/stellar-sdk";
import { predict } from "./dist/observer.js";
const key = Keypair.fromSecret(
  JSON.parse(
    fs.readFileSync(process.env.HOME + "/.immune-v4-cli/demo.json"),
  )[6],
);
const o = await vault(1);
const receipt = await watch(o.id, predict(o), key);
console.log(receipt, await opinion(key.publicKey(), 1));
const after = await vault(1);
if (
  after.stopMask !== o.stopMask ||
  after.clearMask !== o.clearMask ||
  after.done !== o.done
)
  throw Error("Unexpected change");
fs.writeFileSync(
  "site/observation.json",
  JSON.stringify({ receipt, before: o, after }, null, 2),
);
