import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { match, route, tally } from "../site/match-policy.js";
import { score, checkText } from "../nova/match-run.mjs";
import { catalog, decode, query, instruction } from "../nova/match.mjs";
import { bin, evidence, params } from "../nova/reconcile-chain.mjs";
import { contextHash13 } from "../dist/thirteen.js";
const load = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
test("PO lookup skips AI and does not merge conflicting references", async () => {
  assert.equal(route("test po-str-884", catalog), 3);
  assert.equal(route("PO-STR-884 PO-STR-890", catalog), null);
  assert.equal(route("PO-ABC-001", catalog), null);
  assert.equal((await checkText("PO-ABC-001", "12")).status, "REVIEW");
  assert.equal(route("cloud tuning", catalog), undefined);
  await assert.rejects(checkText("PO-STR-884", "0"));
});
test("order jitter, model disagreement and incomplete records require review", () => {
  assert.equal(decode({ match: "B" }, true), 3);
  assert.equal(decode({ match: "A" }, true), 4);
  assert.equal(decode({ match: "ALLOW" }, false), null);
  assert.equal(
    tally([
      [3, 4],
      [4, 4],
      [3, 3],
    ]).choice,
    null,
  );
  assert.equal(
    tally([
      [4, 4],
      [4, 4],
      [3, 4],
    ]).choice,
    4,
  );
  for (const text of ["invoice", "both cloud services and security audit"])
    assert.equal(
      match(text, [
        [4, 4],
        [4, 4],
        [4, 4],
      ]).suggestion,
      null,
    );
});
test("pinned order contexts, Testnet check receipts, no float or overflow inputs", () => {
  const c = load("../site/reconcile-chain.json");
  assert.equal(c.network, "Testnet");
  assert.equal(
    createHash("sha256")
      .update(
        bin(),
      )
      .digest("hex"),
    c.wasm,
  );
  assert.deepEqual(c.evidence, evidence);
  for (const item of evidence) {
    const r = c.txs.find((t) => t.receipt.order_id === item.id).receipt;
    assert.equal(r.context, item.context);
    assert.equal(r.order_id, item.id);
    assert.equal(BigInt(r.ceiling) - BigInt(r.paid), BigInt(r.remaining));
    assert.equal(r.duplicate, item.id === 3);
  }
  for (const n of ["0", "-1", "1e3", "1.1", String(2n ** 127n), 1])
    assert.throws(() => params(3, n));
  assert.throws(() => params(7, "1"));
});
for (const suffix of ["", "-validation"])
  test("recompute raw classifier decisions " + suffix, () => {
    const r = load("../site/reconcile-models" + suffix + ".json");
    const guardians = load("../site/nova-evidence.json").guardians;
    for (const s of r.sessions)
      assert.equal(s.sha256, guardians.find((x) => x.id === s.id).modelSha256);
    assert.equal(
      r.promptHash,
      contextHash13([instruction, query("", false), query("", true)]),
    );
    assert.deepEqual(r.texts, load("../nova/match" + suffix + "-inputs.json"));
    assert.deepEqual(
      score(r, load("../nova/match" + suffix + "-labels.json")),
      { scores: r.scores, rows: r.rows },
    );
  });
test("lexical comparator trains on development only", async () => {
  const { compare } = await import("../site/match-compare.js");
  const dev = load("../site/reconcile-models.json").rows;
  const val = load("../site/reconcile-models-validation.json").rows;
  const service = catalog.map((c) => ({ text: c.service, expected: c.id }));
  const a = compare(dev, service, val);
  const b = compare(
    dev,
    service,
    val.map((x) => ({ ...x, expected: null })),
  );
  assert.deepEqual(a.predictions, b.predictions);
  assert.deepEqual(a.scores, { right: 11, wrong: 2, missed: 4, abstained: 3 });
});
