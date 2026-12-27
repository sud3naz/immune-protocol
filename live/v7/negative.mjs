// Read-only Testnet simulations. Never broadcast, sign or pay.
import { read, raw, server, addr } from "../dist/core.js";
import { net } from "../dist/sdk.js";
import { u } from "../dist/seven.js";
import c from "../site/seven.json" with { type: "json" };
import {
  Account,
  nativeToScVal as v,
  rpc,
  Keypair,
} from "@stellar/stellar-sdk";
import assert from "node:assert/strict";
const key = Keypair.random().publicKey();
const pair = v([u(0), u(1)]);
const op = v(new Uint8Array(32).fill(1));
assert.equal(
  (await read(net, "proof", "certificate", u(5), addr(key))).data,
  null,
);
assert.equal(
  (await read({ ...net, vault: c.vault }, "vault", "registered", addr(key)))
    .data,
  false,
);
const args = [addr(key), u(5), op, u(1), v(true), pair, pair];
for (const method of [
  "admit7",
  "enroll",
  "renew",
  "promote",
  "review",
  "flag",
]) {
  const tx = raw(
    new Account(net.payer, "0"),
    c.vault,
    method,
    ...(method === "admit7" ? args : []),
  );
  const sim = await server.simulateTransaction(tx);
  assert(rpc.Api.isSimulationError(sim));
  if (method === "admit7")
    assert.match(sim.error, /WasmVm, InvalidAction|certificate/);
  else assert.match(sim.error, /MissingValue|unknown function|non-existent/i);
  console.log(method, "rejected", sim.error.split("\n")[0].slice(0, 130));
}
