// Testnet fixtures only. Never import into the distributed witness worker.
import { Keypair } from "@stellar/stellar-sdk";
import fs from "node:fs";
export const dir7 = process.env.HOME + "/.immune-v7";
fs.mkdirSync(dir7, { recursive: true, mode: 0o700 });
function key(id) {
  const f = dir7 + "/" + id;
  if (!fs.existsSync(f))
    fs.writeFileSync(f, Keypair.random().secret(), { mode: 0o600, flag: "wx" });
  return Keypair.fromSecret(fs.readFileSync(f, "utf8").trim());
}
export const guards = Array.from({ length: 5 }, (_, i) => key("g" + i));
export const witnesses = Array.from({ length: 3 }, (_, i) =>
  key("w" + i).publicKey(),
);
