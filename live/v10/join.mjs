import fs from "node:fs";
import {
  Keypair,
  scValToNative,
  nativeToScVal as v,
} from "@stellar/stellar-sdk";
import { net } from "../dist/sdk.js";
import { bytes, pinnedCode } from "../dist/seven.js";
import { server, read } from "../dist/core.js";
import { joinHash, historyLive, planValue } from "../dist/mandate.js";
import { sha, profile } from "../v7/engine.mjs";
export const engine = sha(
  "IMMUNE10:rolling+beancount+mad+linear-v1+" + profile(false),
);
export function plan(data) {
  const {
    recipient,
    samples,
    transaction,
    ledger,
    until,
    orgs,
    controls,
    hosts,
  } = data;
  return {
    recipient,
    samples: samples.map(BigInt),
    transaction: bytes(transaction),
    ledger,
    until: BigInt(until),
    orgs: orgs.map(bytes),
    controls: controls.map(bytes),
    hosts: hosts.map(bytes),
  };
}
export async function extraSource(origin, h) {
  const base = new URL(origin);
  if (
    base.protocol !== "https:" ||
    base.origin !== origin ||
    base.hostname ===
      new URL(
        process.env.IMMUNE_TESTNET_RPC || "https://soroban-testnet.stellar.org",
      ).hostname
  )
    throw Error("Select separate HTTPS Horizon origin");
  const res = await fetch(origin + "/transactions/" + h.hash, {
    redirect: "error",
    signal: AbortSignal.timeout(11000),
  });
  if (!res.ok) throw Error("Horizon " + res.status);
  const t = await res.json();
  if (
    t.successful !== true ||
    t.hash !== h.hash ||
    t.ledger !== h.ledger ||
    t.envelope_xdr !== h.envelope
  )
    throw Error("History mismatch");
}
export function privateKey(path) {
  const st = fs.lstatSync(path);
  if (!st.isFile() || st.mode & 0o077) throw Error("Private key file required");
  return Keypair.fromSecret(fs.readFileSync(path, "utf8").trim());
}
