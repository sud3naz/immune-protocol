// Only for generating demo identities on one workstation.
import { Keypair } from "@stellar/stellar-sdk";
import fs from "node:fs";
export const dir8 = process.env.HOME + "/.immune-v8";
fs.mkdirSync(dir8, { recursive: true, mode: 0o700 });
function pub(label) {
  const f = dir8 + "/" + label;
  if (!fs.existsSync(f))
    fs.writeFileSync(f, Keypair.random().secret(), { mode: 0o600, flag: "wx" });
  return Keypair.fromSecret(fs.readFileSync(f, "utf8")).publicKey();
}
export const books = ["erp", "treasury"].map(pub);
export const witnesses = ["a", "b", "c"].map(pub);
