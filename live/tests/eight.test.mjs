import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluate, load8, check8, audit8 } from "../dist/eight.js";
import { journal, reconcile, confirm } from "../dist/books.js";
import { net } from "../dist/sdk.js";
import { Keypair } from "@stellar/stellar-sdk";
import c from "../site/eight.json" with { type: "json" };
import b from "../site/book8.json" with { type: "json" };
import pairs from "../site/eight-records.json" with { type: "json" };
import log from "../site/receipts.json" with { type: "json" };
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
test("ERP and treasury both sign a typed invoice with fixed money fields", async () => {
  const ks = [Keypair.random(), Keypair.random()];
  const conf = { ...c, books: ks.map((k) => k.publicKey()) };
  const { ref, message } = await journal(c.vault, b);
  const bill = {
    to: b.to,
    amount: BigInt(b.amount),
    until: BigInt(b.until),
    signatures: ks.map((k) => k.sign(message)),
  };
  assert.equal(await reconcile(conf, b, bill, b.asset, ref), ref);
  for (const bad of [
    { amount: "400001" },
    { amount: 400000 },
    { asset: b.to },
    { supplier: "OTHER" },
    { invoice: b.invoice + "A" },
    { nonce: "a".repeat(64) },
    { to: conf.books[0] },
    { until: b.until + 1 },
    { unexpected: true },
  ])
    await assert.rejects(reconcile(conf, { ...b, ...bad }, bill, b.asset, ref));
  await assert.rejects(
    reconcile(
      conf,
      b,
      { ...bill, signatures: [bill.signatures[0], bill.signatures[0]] },
      b.asset,
      ref,
    ),
  );
  await assert.rejects(
    reconcile({ ...conf, vault: c.proof }, b, bill, b.asset, ref),
  );
});
test("Changed nonce for same supplier and ID refused by local book journal", () => {
  const dir = fs.mkdtempSync(os.tmpdir() + "/imm8bk-");
  try {
    fs.mkdirSync(dir + "/v8");
    fs.mkdirSync(dir + "/site");
    fs.symlinkSync(fs.realpathSync("dist"), dir + "/dist");
    fs.symlinkSync(fs.realpathSync("node_modules"), dir + "/node_modules");
    fs.writeFileSync(dir + "/package.json", '{"type":"module"}');
    fs.copyFileSync("v8/books.mjs", dir + "/v8/books.mjs");
    fs.copyFileSync("site/net.json", dir + "/site/net.json");
    const k = Keypair.random();
    fs.writeFileSync(dir + "/key", k.secret(), { mode: 0o600 });
    fs.writeFileSync(
      dir + "/site/eight.json",
      JSON.stringify({ ...c, books: [k.publicKey(), c.books[1]] }),
    );
    function sign(nonce) {
      fs.writeFileSync(
        dir + "/entry",
        JSON.stringify({
          ...b,
          nonce,
          until: Math.floor(Date.now() / 86400000) * 86400 + 172800,
        }),
      );
      return execFileSync(process.execPath, ["v8/books.mjs", "key", "entry"], {
        cwd: dir,
        stdio: "pipe",
        encoding: "utf8",
      });
    }
    assert.equal(sign("1".repeat(64)), sign("1".repeat(64)));
    assert.throws(() => sign("2".repeat(64)), /Conflicting supplier invoice/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
test("Same book, model and amount, prior payment changes risk", () => {
  const w = Uint8Array.from([3, 4, 3, 5, 1, 3]);
  assert.equal(evaluate(w, 400000n, false).score, 0);
  assert.equal(evaluate(w, 400000n, true).score, 5);
  assert.equal(evaluate(w, 500001n, false).veto, true);
});
test("Testnet record, wrong remote reference and mismatched transfer", async () => {
  const hash = log["v8-0-settle"];
  const y = await load8(net, c, 1, b, hash);
  assert.equal(y.prior.order, 0n);
  await assert.rejects(load8(net, c, 1, b));
  await assert.rejects(
    confirm(hash, y.prior, c.vault, { ...b, amount: "400001" }),
  );
  await assert.rejects(
    confirm(hash, y.prior, c.vault, { ...b, to: c.books[0] }),
  );
  await assert.rejects(confirm(hash, y.prior, c.proof, b));
  await assert.rejects(confirm(hash, { ...y.prior, order: 1n }, c.vault, b));
  const p = pairs[1][0];
  await check8(c, y, 0, p, true, true);
  const wrong = structuredClone(p);
  wrong[0].record.checks.previous = null;
  for (const q of [[p[0], p[0]], p.slice(1), pairs[0][0], pairs[1][1], wrong])
    await assert.rejects(check8(c, y, 0, q, true, true));
});
test("Paid and held receipts are bound to opposite calls", async () => {
  const x = await audit8(net, c, b, 1, log, pairs[1]);
  assert.equal(x.previous, 0);
  assert.equal(x.paid, false);
  assert.equal(x.votes.length, 3);
  await assert.rejects(
    audit8(
      net,
      c,
      b,
      1,
      { ...log, "v8-1-settle": log["v8-0-settle"] },
      pairs[1],
    ),
  );
});

import archive8 from "../site/archive8.json" with { type: "json" };
import { matchHorizon, horizonCheck } from "../v8/horizon.mjs";
test("Second-source check requires matching envelope, ledger, result and transfer", async () => {
  for (const row of archive8) {
    const claim = { ledger: row.ledger, order: BigInt(row.id) };
    const tx = {
      hash: row.hash,
      successful: true,
      operation_count: 1,
      ledger: row.ledger,
      envelope_xdr: row.envelope,
      result_meta_xdr: row.meta,
    };
    const check = (item) =>
      matchHorizon(item, row.hash, claim, c.vault, b, !row.id);
    assert.equal(check(tx), row.hash);
    for (const changed of [
      { successful: false },
      { ledger: 0 },
      { hash: "" },
      { result_meta_xdr: archive8[1 - row.id].meta },
    ])
      assert.throws(() => check({ ...tx, ...changed }));
    await assert.rejects(
      horizonCheck("http://localhost", row.hash, claim, c.vault, b, !row.id),
    );
    await assert.rejects(
      horizonCheck(
        process.env.IMMUNE_TESTNET_RPC || "https://soroban-testnet.stellar.org",
        row.hash,
        claim,
        c.vault,
        b,
        !row.id,
      ),
    );
  }
});
