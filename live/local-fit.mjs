// Offline training example on *public past* exams. No qualification or reward.
import { spawnSync } from "node:child_process";

import { count } from "./dist/replay.js";
import { modelId } from "./dist/proof.js";
import { challenge, u } from "./dist/arena.js";
import { net } from "./dist/sdk.js";
import { read } from "./dist/core.js";
import { nativeToScVal as v } from "@stellar/stellar-sdk";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const past = await Promise.all([1, 2, 3, 4].map((id) => challenge(id)));
assert.ok(past.every((x) => x.verified));
const rows = (r) =>
  r.tasks.map((t) => [
    t.amount,
    t.remaining,
    t.approvals,
    t.ageDays,
    t.outflowPercent,
    Number(t.repeat),
    !!(r.answers & (1 << t.id)),
  ]);
const dir = mkdtempSync(join(tmpdir(), "immune-fit-"));
try {
  const path = join(dir, "validation.json");
  writeFileSync(path, JSON.stringify(past.slice(2).flatMap(rows)), {
    mode: 0o600,
  });
  const result = spawnSync(
    "python3",
    ["-I", "-B", "python/train.py", "--validation", path],
    { input: JSON.stringify(past.slice(0, 2).flatMap(rows)), encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  const parameters = JSON.parse(result.stdout),
    summary = JSON.parse(result.stderr);
  assert.equal(modelId(parameters), summary.model);
  const masks = [];
  for (const r of past.slice(2)) {
    const mask = await read(
      net,
      "proof",
      "predict",
      v(Buffer.from(parameters)),
      v(Buffer.from(r.caseHex, "hex")),
    );
    masks.push({
      id: r.id,
      ledger: mask.ledger,
      mask: mask.data,
      correct: 20 - count(r.answers ^ mask.data),
    });
  }
  assert.equal(
    masks.reduce((n, m) => n + m.correct, 0),
    summary.validation[0] + summary.validation[1],
  );
  console.log(
    JSON.stringify(
      { parameters, summary, masks, readOnly: true, synthetic: true },
      null,
      2,
    ),
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
