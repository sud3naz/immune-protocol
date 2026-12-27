// This prints constructor arguments. Does not sign or deploy.
import { Keypair } from "@stellar/stellar-sdk";
import { profile } from "./engine.mjs";
const [mode, ...witnesses] = process.argv.slice(2);
if (
  !["provider_tee", "local_replay"].includes(mode) ||
  witnesses.length !== 3 ||
  new Set(witnesses).size !== 3
)
  throw Error(
    "Choose provider_tee or local_replay and supply three different public G-addresses",
  );
const tee = mode === "provider_tee";
const engine = profile(tee);
const raw = witnesses.map((s) =>
  Buffer.from(Keypair.fromPublicKey(s).rawPublicKey()).toString("hex"),
);
console.log(
  JSON.stringify(
    {
      manifest: { tee, engine, witnesses },
      constructorArgs: [
        "--engine",
        engine,
        "--witnesses",
        JSON.stringify(raw),
        ...(tee ? ["--tee"] : []),
      ],
    },
    null,
    2,
  ),
);
