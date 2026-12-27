import test from "node:test";
import assert from "node:assert/strict";
import { Keypair } from "@stellar/stellar-sdk";
import { plan } from "../v9/join.mjs";
import { vet, challenge, parent, checkGroups } from "../v9/registry.mjs";
import { net } from "../dist/sdk.js";
import { joinHash, verifyHistory, behavior } from "../dist/mandate.js";
import { bytes } from "../dist/seven.js";
import { check9, load9 } from "../dist/nine.js";
import c from "../site/nine.json" with { type: "json" };
import h from "../site/history9.json" with { type: "json" };
import records from "../site/nine-records.json" with { type: "json" };
import profile from "../site/plan9.json" with { type: "json" };
import bills from "../site/bills9.json" with { type: "json" };
import a from "../site/archive9.json" with { type: "json" };
const p = plan(profile);
test("V9 historical envelope binds all nine payments, source and destination", () => {
  verifyHistory(net, p, h);
  for (const change of [
    { source: h.to },
    { ledger: h.ledger + 1 },
    { to: h.source },
    { entries: [...h.entries].reverse() },
    { hash: "0".repeat(64) },
  ])
    assert.throws(() => verifyHistory(net, p, { ...h, ...change }));
});
test("V9 median, zero MAD, boundary, new recipient, split spend", () => {
  assert.deepEqual(behavior(p, h.to, 185000n, 0n), {
    median: 100000n,
    mad: 2000n,
    changed: false,
    high: true,
    budget: false,
    spent: 0n,
  });
  assert(behavior(p, h.source, 100000n, 0n).changed);
  assert.equal(behavior(p, h.to, 125000n, 0n).high, false);
  assert(
    behavior({ ...p, samples: Array(9).fill(100000n) }, h.to, 125001n, 0n).high,
  );
  assert(behavior(p, h.to, 99000n, 202000n).budget);
  assert.throws(() => behavior({ ...p, samples: [] }, h.to, 100000n, 0n));
});
test("V9 enrollment cannot be reused in a different vault or with a changed history", async () => {
  const verify = async (conf, p) =>
    Keypair.fromPublicKey(c.witnesses[0]).verify(
      bytes(await joinHash(net, conf, p)),
      bytes(a.consents[0]),
    );
  assert(await verify(c, p));
  assert(!(await verify({ ...c, vault: c.rewards }, p)));
  assert(!(await verify(c, { ...p, samples: [...p.samples].reverse() })));
  await assert.rejects(
    joinHash(net, c, { ...p, hosts: Array(3).fill(p.hosts[0]) }),
  );
});
test("V9 registrar rejects shared management, custody and missing parent records", async () => {
  const rows = [0, 1, 2].map((i) => ({
    key: "k" + i,
    lei: "l" + i,
    domain: "d" + i,
    custody: "c" + i,
    group: "g" + i,
  }));
  for (const k of Object.keys(rows[0]))
    assert.throws(() =>
      checkGroups([rows[0], { ...rows[1], [k]: rows[0][k] }, rows[2]]),
    );
  await assert.rejects(
    parent("1".repeat(20), async () => ({
      data: {
        id: "1".repeat(20),
        attributes: {
          entity: { status: "ACTIVE" },
          registration: { status: "ISSUED" },
        },
        relationships: {},
      },
    })),
    /unreported/,
  );
});
test("V9 synthetic registrar responses bind HTTPS documents to key, expiry and vault", async () => {
  const ks = [0, 1, 2].map(() => Keypair.random());
  const cfg = { ...c, witnesses: ks.map((k) => k.publicKey()) };
  const rows = ks.map((k, i) => ({
    lei: String(i + 1).repeat(20),
    domain: "org" + i + ".invalid",
    key: k.publicKey(),
    custody: "unit-" + i,
    expires: Math.floor(Date.now() / 1000) + 3600,
  }));
  const fake = async (url) => {
    const rec = rows.findIndex((r) => url.includes(r.domain));
    if (rec >= 0) {
      const hash = challenge(cfg, rows[rec]);
      return {
        hash,
        signature: Buffer.from(ks[rec].sign(bytes(hash))).toString("hex"),
      };
    }
    const id = url.split("/")[6];
    return {
      data: {
        id: url.endsWith("/ultimate-parent")
          ? String(Number(id[0]) + 3).repeat(20)
          : id,
        attributes: {
          entity: { status: "ACTIVE" },
          registration: { status: "ISSUED" },
        },
        relationships: {
          "ultimate-parent": {
            links: { "lei-record": url + "/ultimate-parent" },
          },
        },
      },
    };
  };
  assert.equal((await vet(cfg, rows, fake)).orgs.length, 3);
  await assert.rejects(
    vet({ ...cfg, vault: c.rewards }, rows, fake),
    /Domain proof/,
  );
});
test("V9 two selected witness signatures must agree with chain assessment", async () => {
  const x = await load9(net, c, 1, bills[1], h);
  const pair = records[1][0];
  await check9(c, x, 0, pair, true, true);
  const wrong = structuredClone(pair);
  wrong[1].record.checks.risk.high = false;
  for (const changes of [
    wrong,
    [pair[0], pair[0]],
    records[0][0],
    records[1][1],
  ])
    await assert.rejects(check9(c, x, 0, changes, true, true));
});

import { horizonRead } from "../v9/retry.mjs";
test("Public audit retries only transient Horizon responses within a fixed bound", async () => {
  const waits = [];
  const sleep = async (ms) => waits.push(ms);
  let calls = 0;
  const saturated = async () => {
    calls++;
    throw Error("Horizon unavailable: 429");
  };
  await assert.rejects(horizonRead(saturated, sleep), /429/);
  assert.deepEqual(waits, [3000, 12000, 45000]);
  assert.equal(calls, 4);
  await assert.rejects(
    horizonRead(async () => {
      throw Error("Horizon receipt mismatch");
    }, sleep),
    /mismatch/,
  );
  assert.equal(waits.length, 3);
  assert.equal(
    await horizonRead(async () => {
      if (calls++ === 4) throw Error("Horizon 503");
      return true;
    }, sleep),
    true,
  );
  assert.equal(waits.length, 4);
});
