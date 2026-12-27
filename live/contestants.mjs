import { Keypair, Operation } from "@stellar/stellar-sdk";
import fs from "node:fs";
const f = process.env.HOME + "/.immune-v4-cli/players.json";
if (!fs.existsSync(f))
  fs.writeFileSync(
    f,
    JSON.stringify([Keypair.random().secret(), Keypair.random().secret()]),
    { mode: 0o600, flag: "wx" },
  );
const p = JSON.parse(fs.readFileSync(f)).map((x) => Keypair.fromSecret(x));
const { run } = await import("./admin.mjs");
await run(
  "playAccounts",
  p.map((k) =>
    Operation.createAccount({
      destination: k.publicKey(),
      startingBalance: "4",
    }),
  ),
  true,
);
