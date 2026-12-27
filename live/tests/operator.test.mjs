import test from "node:test";
import assert from "node:assert/strict";
import { Keypair } from "@stellar/stellar-sdk";
import { vet, challenge, parent, checkGroups } from "../v10/registry.mjs";
import { net } from "../dist/sdk.js";
import { bytes } from "../dist/seven.js";
import { check9, load9 } from "../dist/nine.js";
import c from "../site/ten.json" with { type: "json" };
import h from "../site/history10.json" with { type: "json" };
import records from "../site/ten-records.json" with { type: "json" };
import bills from "../site/bills10.json" with { type: "json" };
test("V10 registrar rejects shared management, custody and missing parent records", async () => {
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
test("V10 synthetic registrar responses bind HTTPS documents to key, expiry and vault", async () => {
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
test("V10 two selected witness signatures must agree with chain assessment", async () => {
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
