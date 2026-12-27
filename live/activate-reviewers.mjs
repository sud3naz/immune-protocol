// Activate missing Testnet demo panel accounts only. No operator keys shared.
import { run, n, r, keys } from "./admin.mjs";
import { read } from "./dist/core.js";
import { Operation, Networks } from "@stellar/stellar-sdk";
import assert from "node:assert/strict";
assert.equal((await r.getNetwork()).passphrase, Networks.TESTNET);
const cfg = (await read(n, "arena", "policy")).data;
const ops = [];
for (let i = 8; i < 16; i++) {
  const dest = keys[i].publicKey();
  assert.equal(cfg.panel[i], dest);
  const a = await fetch("https://horizon-testnet.stellar.org/accounts/" + dest);
  if (a.status === 404)
    ops.push(
      Operation.createAccount({ destination: dest, startingBalance: "2" }),
    );
  else if (!a.ok) throw Error("Horizon unavailable " + a.status);
}
if (ops.length) await run("v5ActivatePanel", ops, true);
for (let i = 8; i < 16; i++) await r.getAccount(cfg.panel[i]);
console.log("All five jurors and all three appeal accounts active.");
