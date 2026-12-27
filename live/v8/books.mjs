import { Keypair } from "@stellar/stellar-sdk";
import fs from "node:fs";
import { journal } from "../dist/books.js";
import c from "../site/eight.json" with { type: "json" };
import n from "../site/net.json" with { type: "json" };
const [key, file] = process.argv.slice(2);
const stat = fs.lstatSync(key);
if (!stat.isFile() || stat.mode & 0o077)
  throw Error("Private key file required");
const signer = Keypair.fromSecret(fs.readFileSync(key, "utf8").trim());
const index = c.books.indexOf(signer.publicKey());
const entry = JSON.parse(fs.readFileSync(file, "utf8"));
if (index < 0 || entry.asset !== n.asset || entry.until <= Date.now() / 1000)
  throw Error("Unregistered or expired");
const { ref, message } = await journal(c.vault, entry);
// Persist one immutable mapping per supplier and invoice, independent of the random nonce.
const fileId = await import("node:crypto").then(({ createHash }) =>
  createHash("sha256")
    .update(JSON.stringify([entry.supplier, entry.invoice]))
    .digest("hex"),
);
const lock = key + ".invoice." + fileId;
const statement = Buffer.from(message).toString("hex");
try {
  fs.writeFileSync(lock, statement, { flag: "wx", mode: 0o600 });
} catch (e) {
  if (e.code !== "EEXIST" || fs.readFileSync(lock, "utf8") !== statement)
    throw Error("Conflicting supplier invoice");
}
console.log(
  JSON.stringify({
    index,
    ref,
    signature: Buffer.from(signer.sign(message)).toString("hex"),
  }),
);
