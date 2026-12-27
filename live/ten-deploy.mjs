import { keys, n } from "./admin.mjs";
import { witnesses, books } from "./ten-keys.mjs";
import { profile, sha } from "./v7/engine.mjs";
import { execFileSync } from "node:child_process";
import { Keypair } from "@stellar/stellar-sdk";
import fs from "node:fs";
const file = "site/ten.json";
const engine = sha(
  "IMMUNE10:rolling+beancount+mad+linear-v1+" + profile(false),
);
const conf = fs.existsSync(file)
  ? JSON.parse(fs.readFileSync(file))
  : {
      engine,
      witnesses,
      books,
      wasm: sha(fs.readFileSync("../immune_v10.wasm")),
      proof: n.proof,
      tee: false,
    };
if (
  conf.wasm !== sha(fs.readFileSync("../immune_v10.wasm")) ||
  engine !== conf.engine
)
  throw Error("Use a new deployment manifest");
function deploy(name, wasm, ...args) {
  if (conf[name]) return;
  const address = execFileSync(
    "stellar",
    [
      "contract",
      "deploy",
      "--config-dir",
      process.env.HOME + "/.immune-v4-cli",
      "--network",
      "testnet",
      "--source",
      "immune4-demo",
      "--wasm",
      "../immune_" + wasm + ".wasm",
      "--",
      ...args,
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
  ).trim();
  if (!/^C[A-Z2-7]{55}$/.test(address))
    throw Error("Invalid deployment address");
  conf[name] = address;
  fs.writeFileSync(file, JSON.stringify(conf, null, 2));
}
deploy(
  "vault",
  "v10",
  "--owner",
  n.payer,
  "--asset",
  n.asset,
  "--panel",
  JSON.stringify(keys.slice(0, 16).map((k) => k.publicKey())),
  "--baseline",
  sha("immune-v10:xlm-limit=500000:invoice"),
  "--witnesses",
  JSON.stringify(
    witnesses.map((k) =>
      Buffer.from(Keypair.fromPublicKey(k).rawPublicKey()).toString("hex"),
    ),
  ),
  "--books",
  JSON.stringify(
    books.map((k) =>
      Buffer.from(Keypair.fromPublicKey(k).rawPublicKey()).toString("hex"),
    ),
  ),
  "--engine",
  engine,
);
deploy("rewards", "rewards", "--vault", conf.vault, "--ceiling", "30000");
