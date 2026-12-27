import { propose, consent } from "./dist/admission.js";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { Keypair } from "@stellar/stellar-sdk";
import assert from "node:assert/strict";
const trial = JSON.parse(readFileSync("site/trial.json"));
const who = Keypair.fromSecret(
  JSON.parse(readFileSync(process.env.HOME + "/.immune-v4-cli/lab6.json"))[2],
);
assert.equal(who.publicKey(), trial.account);
const p = {
  account: who.publicKey(),
  model: trial.bind.model,
  operator: createHash("sha256")
    .update("testnet synthetic op linear-6")
    .digest("hex"),
  family: 7,
  flow: false,
  expires: Math.floor(Date.now() / 1000) + 14 * 86400,
  round: 4,
};
const signed = await consent(await propose(p), who);
execFileSync(process.execPath, ["admit.mjs", "approve", "--confirm"], {
  input: JSON.stringify(signed),
  stdio: ["pipe", "inherit", "inherit"],
});
