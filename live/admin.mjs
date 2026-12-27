import {
  rpc,
  TransactionBuilder,
  Networks,
  Contract,
  Operation,
  Keypair,
  nativeToScVal as v,
  scValToNative,
  Address,
  authorizeEntry,
} from "@stellar/stellar-sdk";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createHash } from "node:crypto";
const dir = process.env.HOME + "/.immune-v4-cli",
  n = JSON.parse(fs.readFileSync("site/net.json"));
const payer = Keypair.fromSecret(
  execFileSync(
    "stellar",
    ["keys", "secret", "immune4-demo", "--config-dir", dir],
    { encoding: "utf8" },
  ).trim(),
);
if (payer.publicKey() !== n.payer) throw Error("payer mismatch");
const keys = JSON.parse(fs.readFileSync(dir + "/demo.json")).map((s) =>
  Keypair.fromSecret(s),
);
const r = new rpc.Server("https://soroban-testnet.stellar.org"),
  net = Networks.TESTNET;
const file = "site/receipts.json",
  log = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {};
const wait = (ms) => new Promise((f) => setTimeout(f, ms));
const addr = (x) => v(x, { type: "address" }),
  u = (x) => v(x, { type: "u32" }),
  l = (x) => v(BigInt(x), { type: "u64" }),
  num = (x) => v(BigInt(x), { type: "i128" }),
  h = (x) =>
    v(
      createHash("sha256")
        .update("fixture-" + x)
        .digest(),
    );
const obj = (o) =>
  v(o, {
    type: Object.fromEntries(Object.keys(o).map((k) => [k, ["symbol", null]])),
  });
async function run(label, ops, classic = false, external = null, retries = 4) {
  if (log[label]) return;
  const b = new TransactionBuilder(await r.getAccount(n.payer), {
    networkPassphrase: net,
    fee: "1000",
  });
  ops.forEach((op) => b.addOperation(op));
  let tx = b.setTimeout(150).build();
  if (!classic) {
    const sim = await r.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(sim))
      throw Error(label + " " + sim.error.slice(0, 500));
    for (const [i, a] of sim.result.auth.entries()) {
      const c = a.credentials;
      if (c.type === "sorobanCredentialsSourceAccount") continue;
      const pub = Address.fromScAddress(
        (c.address ?? c.addressV2).address,
      ).toString();
      if (external && external.account === pub) {
        if (
          external.signed.rootInvocation.toXdr("hex") !==
          a.rootInvocation.toXdr("hex")
        )
          throw Error("Approval mismatch");
        sim.result.auth[i] = external.signed;
        continue;
      }
      const k = keys.find((k) => k.publicKey() === pub);
      if (!k) throw Error("unknown signer");
      sim.result.auth[i] = await authorizeEntry(
        a,
        k,
        sim.latestLedger + 60,
        net,
      );
    }
    tx = rpc.assembleTransaction(tx, sim).build();
    if (
      external ||
      sim.result.auth.some(
        (entry) => entry.credentials.type !== "sorobanCredentialsSourceAccount",
      )
    ) {
      // Recompute with actual nonces. Catch unactivated panel accounts
      // and invalid authorization before broadcasting a Testnet transaction.
      const checked = await r.simulateTransaction(tx, undefined, "enforce");
      if (!rpc.Api.isSimulationSuccess(checked))
        throw Error(checked.error.slice(0, 350));
      tx = rpc.assembleTransaction(tx, checked).build();
      if (external && Number(tx.fee) > 300000)
        throw Error("Admission fee guard");
    }
  }
  tx.sign(payer);
  const sent = await r.sendTransaction(tx);
  console.log(label, sent.status, sent.hash);
  if (sent.status === "TRY_AGAIN_LATER" && retries > 0) {
    await wait(6300);
    return run(label, ops, classic, external, retries - 1);
  }
  if (sent.status !== "PENDING")
    throw Error(
      JSON.stringify(sent.errorResult?.result, (_, x) =>
        typeof x === "bigint" ? String(x) : x,
      )?.slice(0, 480),
    );
  for (let i = 0; i < 50; i++) {
    await wait(1800);
    const t = await r.getTransaction(sent.hash);
    if (t.status === "NOT_FOUND") continue;
    if (t.status !== "SUCCESS")
      throw Error(
        label +
          " " +
          t.status +
          " " +
          JSON.stringify(t.resultXdr.result, (_, x) =>
            typeof x === "bigint" ? String(x) : x,
          ).slice(0, 400),
      );
    Object.assign(
      log,
      fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {},
      { [label]: sent.hash },
    );
    fs.writeFileSync(file, JSON.stringify(log, null, 2));
    console.log("OK", label);
    return;
  }
  throw Error("timeout");
}
const call = (label, c, f, ...args) =>
  run(label, [new Contract(c).call(f, ...args)]);
export { call, run, keys, n, addr, num, u, l, obj, h, log, v, r, wait };
