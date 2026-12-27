import { Keypair, Asset, Networks } from "@stellar/stellar-sdk";
import { execFileSync as exec } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
let dir = process.env.HOME + "/.immune-v4-cli",
  file = dir + "/demo.json";
if (!fs.existsSync(file))
  fs.writeFileSync(
    file,
    JSON.stringify(Array.from({ length: 23 }, () => Keypair.random().secret())),
    { mode: 0o600, flag: "wx" },
  );
const keys = JSON.parse(fs.readFileSync(file)).map((x) =>
  Keypair.fromSecret(x).publicKey(),
);
const base = [
  "--config-dir",
  dir,
  "--network",
  "testnet",
  "--source",
  "immune4-demo",
];
const addr = exec(
  "stellar",
  ["keys", "address", "immune4-demo", "--config-dir", dir],
  { encoding: "utf8" },
).trim();
const config = fs.existsSync("site/net.json")
  ? JSON.parse(fs.readFileSync("site/net.json"))
  : { payer: addr, asset: Asset.native().contractId(Networks.TESTNET) };
function deploy(name, wasm, args) {
  if (config[name] || process.argv[2] !== name) return;
  const out = exec(
    "stellar",
    [
      "contract",
      "deploy",
      ...base,
      "--wasm",
      "../" + wasm + ".wasm",
      "--",
      ...args,
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
  ).trim();
  if (!/^C[A-Z2-7]{55}$/.test(out)) throw Error("Unexpected CLI output " + out);
  config[name] = out;
  fs.writeFileSync("site/net.json", JSON.stringify(config, null, 2));
  console.log(name, out);
}
deploy("vault", "immune_pilot", [
  "--owner",
  addr,
  "--asset",
  config.asset,
  "--panel",
  JSON.stringify(keys.slice(0, 16)),
  "--baseline",
  createHash("sha256")
    .update("immune-v4-testnet-demo:single-native;limit=500000")
    .digest("hex"),
]);
deploy("rewards", "immune_rewards", [
  "--vault",
  config.vault,
  "--ceiling",
  "7500",
]);
deploy("shadow", "immune_shadow", ["--vault", config.vault]);
deploy("arena", "immune_pilot", [
  "--owner",
  addr,
  "--asset",
  config.asset,
  "--panel",
  JSON.stringify(keys.slice(0, 16)),
  "--baseline",
  createHash("sha256").update("immune-v5-arena-limit-500000").digest("hex"),
]);
deploy("arenaRewards", "immune_rewards", [
  "--vault",
  config.arena,
  "--ceiling",
  "30000",
]);
if (process.argv[2] === "proof") {
  const people = process.env.IMMUNE_PUBLIC_AUTHORS
    ? JSON.parse(process.env.IMMUNE_PUBLIC_AUTHORS)
    : JSON.parse(fs.readFileSync(dir + "/lab6.json"))
        .slice(0, 2)
        .map((s) => Keypair.fromSecret(s).publicKey());
  if (
    !Array.isArray(people) ||
    people.length !== 2 ||
    new Set(people).size !== 2 ||
    people.some((k) => !/^G[A-Z2-7]{55}$/.test(k))
  )
    throw Error("Two distinct author addresses required");
  deploy("proof", "immune_proof", [
    "--vault",
    config.arena,
    "--authors",
    JSON.stringify(people.slice(0, 2)),
  ]);
}

if (process.argv[2] === "proof") await import("./activate-reviewers.mjs");
