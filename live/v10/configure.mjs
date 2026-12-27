// No keys or credentials required. Construct a Testnet profile for separate hosts.
import { Keypair } from "@stellar/stellar-sdk";
import { profile, sha } from "../v7/engine.mjs";
const keys = process.argv.slice(2);
if (keys.length !== 5 || new Set(keys).size !== 5)
  throw Error("Five distinct public keys required: ERP TREASURY A B C");
const raw = keys.map((k) =>
  Buffer.from(Keypair.fromPublicKey(k).rawPublicKey()).toString("hex"),
);
const engine = sha(
  "IMMUNE10:rolling+beancount+mad+linear-v1+" + profile(false),
);
console.log(
  JSON.stringify(
    {
      manifest: {
        engine,
        tee: false,
        books: keys.slice(0, 2),
        witnesses: keys.slice(2),
      },
      args: [
        "--engine",
        engine,
        "--books",
        JSON.stringify(raw.slice(0, 2)),
        "--witnesses",
        JSON.stringify(raw.slice(2)),
      ],
    },
    null,
    2,
  ),
);
