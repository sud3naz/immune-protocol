import { Keypair, Operation } from "@stellar/stellar-sdk";
import fs from "node:fs";
import { run } from "./admin.mjs";
const path = process.env.HOME + "/.immune-v4-cli/lab6.json";
if (!fs.existsSync(path))
  fs.writeFileSync(
    path,
    JSON.stringify(Array.from({ length: 3 }, () => Keypair.random().secret())),
    { flag: "wx", mode: 0o600 },
  );
const people = JSON.parse(fs.readFileSync(path)).map((s) =>
  Keypair.fromSecret(s),
);
await run(
  "lab6Accounts",
  people.map((x) =>
    Operation.createAccount({
      destination: x.publicKey(),
      startingBalance: "5",
    }),
  ),
  true,
);
