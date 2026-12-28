import {
  Operation,
  Address,
  Asset,
  Keypair,
  Networks,
  Contract,
  nativeToScVal as v,
} from "@stellar/stellar-sdk";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import { submit11 } from "../dist/tx11.js";
import { addr } from "../dist/core.js";
import { u, pinnedCode } from "../dist/seven.js";
const key = (name) =>
  Keypair.fromSecret(
    fs
      .readFileSync(os.homedir() + "/.immune-v11/" + name + ".key", "utf8")
      .trim(),
  );
const payer = key("sponsor"),
  owner = payer.publicKey(),
  book = key("book").publicKey(),
  payee = key("payee").publicKey(),
  asset = Asset.native().contractId(Networks.TESTNET);
const wasm = fs.readFileSync("../immune_v11.wasm"),
  hash = createHash("sha256").update(wasm).digest();
const file = "site/eleven.json";
const cfg = fs.existsSync(file)
  ? JSON.parse(fs.readFileSync(file))
  : {
      network: "Testnet",
      wasm: hash.toString("hex"),
      owner,
      book,
      payee,
      asset,
      seconds: 45,
    };
if (cfg.wasm !== hash.toString("hex") || cfg.owner !== owner)
  throw Error("Different deployment");
const save = () => fs.writeFileSync(file, JSON.stringify(cfg, null, 2) + "\n");
if (!cfg.upload) {
  let res = await submit11(
    payer,
    Operation.uploadContractWasm({ wasm }),
    60000000,
  );
  cfg.upload = res.hash;
  save();
  console.log("upload", res.hash);
}
if (!cfg.vault) {
  const res = await submit11(
    payer,
    Operation.createCustomContract({
      address: new Address(owner),
      wasmHash: hash,
      constructorArgs: [
        addr(owner),
        addr(book),
        addr(payee),
        addr(asset),
        u(cfg.seconds),
      ],
    }),
    2000000,
  );
  cfg.vault = res.receipt;
  cfg.deploy = res.hash;
  save();
  console.log("vault", cfg.vault);
}
await pinnedCode(cfg.vault, cfg.wasm);
if (!cfg.fund) {
  const res = await submit11(
    payer,
    new Contract(cfg.vault).call(
      "fund",
      v(10000000n, { type: "i128" }),
      v(1000000n, { type: "i128" }),
    ),
    500000,
  );
  cfg.fund = res.hash;
  save();
  console.log("fund", res.hash);
}
