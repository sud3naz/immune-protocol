// Testnet only. Never read production keys. Idempotent account creation.
import {
  Keypair,
  Networks,
  TransactionBuilder,
  Operation,
} from "@stellar/stellar-sdk";
import { server } from "../dist/core.js";
import fs from "node:fs";
import os from "node:os";
const dir = os.homedir() + "/.immune-v11";
fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
const names = [
  "sponsor",
  "book",
  "payee",
  "qwen",
  "tree",
  "nearest",
  "guest",
  "funded",
];
const [owner, ...others] = names.map((name) => {
  const key = dir + "/" + name + ".key";
  if (!fs.existsSync(key))
    fs.writeFileSync(key, Keypair.random().secret(), {
      mode: 0o600,
      flag: "wx",
    });
  return Keypair.fromSecret(fs.readFileSync(key, "utf8").trim());
});
if ((await server.getNetwork()).passphrase !== Networks.TESTNET)
  throw Error("Wrong network");
const who = owner.publicKey();
if (!(await server.getAccount(who).catch(() => null))) {
  const r = await fetch("https://friendbot.stellar.org/?addr=" + who);
  if (!r.ok) throw Error("Testnet Friendbot " + r.status);
}
const b = new TransactionBuilder(await server.getAccount(who), {
  networkPassphrase: Networks.TESTNET,
  fee: "1000",
});
let create = 0;
for (const key of others)
  if (!(await server.getAccount(key.publicKey()).catch(() => null))) {
    b.addOperation(
      Operation.createAccount({
        destination: key.publicKey(),
        startingBalance: "12",
      }),
    );
    create++;
  }
if (create) {
  const tx = b.setTimeout(90).build();
  tx.sign(owner);
  console.log((await server.sendTransaction(tx)).hash);
}
console.log("Testnet sponsor", who);
