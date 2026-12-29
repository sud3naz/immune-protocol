import { existsSync, readFileSync, writeFileSync } from "node:fs";
import {
  Address,
  Contract,
  Keypair,
  Operation,
  nativeToScVal as v,
} from "@stellar/stellar-sdk";
import { addr, read, preflightRead } from "../dist/core.js";
import {
  testnet13,
  submit13,
  fundIdentity13,
  clean13,
  contextHash13,
} from "../dist/thirteen.js";
import { pinnedCode, u } from "../dist/seven.js";
import { WASM13_NOVA_SHA256 } from "../dist/thirteen-nova.js";
import { orderContext } from "./nova-audit.mjs";
import { NOVA_SCENARIOS } from "./scenarios.mjs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

const file = (name) => new URL("../site/" + name, import.meta.url);
const m = JSON.parse(readFileSync(file("nova-evidence.json")));
const bytes = (hex) => v(Buffer.from(hex, "hex"));
const nova = "CC35OPKV2ZEAOTZWY34HNUSJNW2RCZKR4JI3KBA2QVAI5WM3VBE2S7NC";
assert.equal(m.vault, nova);
export const evidence = [3, 4].map((id) => {
  const item = m.scenarios.find((x) => x.orderId === id);
  const ctx = orderContext(
    NOVA_SCENARIOS.find((s) => s.id === item.scenarioId),
  );
  assert.equal(ctx.po.amount, ctx.amount);
  return { id, ctx, context: contextHash13(ctx), tx: item.txs.settle };
});
export function params(id, n) {
  assert(
    typeof n === "string" &&
      /^[1-9]\d{0,38}$/.test(n) &&
      BigInt(n) < 2n ** 127n,
    "positive i128 stroops only",
  );
  const row = evidence.find((x) => x.id === id);
  assert(row, "Unrecognized PO");
  return [
    u(id),
    bytes(row.context),
    bytes(row.ctx.vendorToken),
    addr(m.accounts.payee),
    v(BigInt(n), { type: "i128" }),
  ];
}
export function bin() {
  const kit = new URL("../immune_reconcile.wasm", import.meta.url);
  const wasm = readFileSync(existsSync(kit) ? kit : new URL("../../immune_reconcile.wasm", import.meta.url));
  assert.equal(createHash("sha256").update(wasm).digest("hex"), "05c4be1b670ef49ea36fc31a343eefa5674dd121a976f16db8a634ddc3ea96d4");
  return wasm;
}
async function pin(cfg) {
  await testnet13();
  await preflightRead(() => pinnedCode(nova, WASM13_NOVA_SHA256));
  assert.equal(cfg.wasm, createHash("sha256").update(bin()).digest("hex"));
  await preflightRead(() => pinnedCode(cfg.contract, cfg.wasm));
}
export async function lookup(id, amount) {
  const cfg = JSON.parse(readFileSync(file("reconcile-chain.json")));
  assert.equal(
    cfg.contract,
    "CACGZBR47OLSLOM27C7VJ55KMI6IFA4BA4VZHWTEQEGVD3BT74MTOKG2",
  );
  await pin(cfg);
  const { ledger, data } = await read(
    { vault: cfg.contract, payer: m.accounts.owner },
    "vault",
    "check",
    ...params(id, amount),
  );
  return { ledger, ...clean13(data) };
}
async function deploy() {
  await testnet13();
  await pinnedCode(nova, WASM13_NOVA_SHA256);
  const who = Keypair.random();
  await fundIdentity13(who.publicKey());
  const txs = [];
  async function send(op) {
    const { archive, ...tx } = await submit13(
      who,
      op,
      txs.length === 0 ? 100000000 : 10000000,
    );
    txs.push(tx);
    console.log(tx.hash, tx.receipt);
    return tx.receipt;
  }
  const wasm = await send(Operation.uploadContractWasm({ wasm: bin() }));
  const contract = await send(
    Operation.createCustomContract({
      address: new Address(who.publicKey()),
      wasmHash: Buffer.from(wasm, "hex"),
      constructorArgs: [addr(nova)],
    }),
  );
  const cfg = {
    network: "Testnet",
    contract,
    wasm,
    nova,
    payee: m.accounts.payee,
    txs,
    evidence,
  };
  await pin(cfg);
  for (const row of evidence) {
    const r = await send(
      new Contract(contract).call("check", ...params(row.id, "4850000")),
    );
    assert.equal(r.context, row.context);
    assert.equal(r.order_id, row.id);
    assert.equal(r.requested, "4850000");
  }
  writeFileSync(
    file("reconcile-" + contract + ".json"),
    JSON.stringify(cfg, null, 2) + "\n",
    { flag: "wx" },
  );
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  if (process.argv[2] === "--deploy-testnet") await deploy();
  else console.log(await lookup(Number(process.argv[2]), process.argv[3]));
}
