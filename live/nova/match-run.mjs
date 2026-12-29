import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { catalog, infer, decode, instruction, query } from "./match.mjs";
import { match, route } from "../site/match-policy.js";
import { lookup } from "./reconcile-chain.mjs";
import { pathToFileURL } from "node:url";
import { contextHash13 } from "../dist/thirteen.js";

const file = (name) => new URL(name, import.meta.url);
const read = (name) => JSON.parse(readFileSync(file(name)));
export function votesFor(sessions, i) {
  return sessions.map((s) =>
    s.rows[i].map(({ raw, choice }, k) => {
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = null;
      }
      const value = decode(parsed, k === 1);
      assert.equal(value, choice);
      return value;
    }),
  );
}
export function score(run, labels) {
  const { texts, sessions } = run;
  assert.equal(labels.length, texts.length);
  assert.equal(sessions.length, 3);
  assert.equal(new Set(sessions.map((s) => s.sha256)).size, 3);
  const scores = {};
  const rows = texts.map((text, i) => {
    const pairs = votesFor(sessions, i);
    const result = match(text, pairs);
    const expected = labels[i];
    for (const [name, v] of Object.entries({
      keywords: result.rule,
      models: result.choice,
      guarded: result.suggestion,
    })) {
      const s = (scores[name] ??= {
        right: 0,
        wrong: 0,
        missed: 0,
        abstained: 0,
      });
      if (v === null) s[expected === null ? "abstained" : "missed"]++;
      else s[expected === v ? "right" : "wrong"]++;
    }
    return { text, pairs, ...result, expected };
  });
  return { scores, rows };
}
export async function checkText(text, amount) {
  if (
    typeof text !== "string" ||
    !text.trim() ||
    text.length > 480 ||
    typeof amount !== "string" ||
    !/^[1-9]\d{0,38}$/.test(amount) ||
    BigInt(amount) >= 2n ** 127n
  )
    throw Error("Invalid invoice or amount");
  const reference = route(text, catalog);
  const pairs =
    reference === undefined ? votesFor(await infer([text]), 0) : null;
  const candidate = pairs ? match(text, pairs).suggestion : reference;
  const check = candidate ? await lookup(candidate, amount) : null;
  return {
    pairs,
    candidate,
    check,
    mode: pairs ? "local models" : "purchase order reference",
    status: !check
      ? "REVIEW"
      : pairs
        ? "REVIEW_MATCH"
        : check.duplicate
          ? "DUPLICATE"
          : check.over_cap
            ? "OVER_CAP"
            : "REVIEW",
  };
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const [mode, arg, amount] = process.argv.slice(2);
  if (mode === "--check")
    console.log(JSON.stringify(await checkText(arg, amount), null, 2));
  else {
    const suffix = arg === "validation" ? "-validation" : "";
    const path = "../site/reconcile-models" + suffix + ".json";
    const texts = read("./match" + suffix + "-inputs.json");
    const promptHash = contextHash13([
      instruction,
      query("", false),
      query("", true),
    ]);
    const run =
      mode === "--run" ? { texts, sessions: await infer(texts) } : read(path);
    assert.deepEqual(run.texts, texts);
    const report = score(run, read("./match" + suffix + "-labels.json"));
    if (mode === "--run")
      writeFileSync(
        file(path),
        JSON.stringify({ ...run, promptHash, ...report }, null, 2) + "\n",
      );
    else {
      assert.equal(run.promptHash, promptHash);
      assert.deepEqual(report, { scores: run.scores, rows: run.rows });
    }
    console.table(report.scores);
  }
}
