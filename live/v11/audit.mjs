import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import {
  Asset,
  Keypair,
  Networks,
  StrKey,
  TransactionBuilder,
  scValToNative as val,
  xdr,
} from "@stellar/stellar-sdk";
import { server, preflightRead } from "../dist/core.js";
import { cfg, query, sealHash } from "../dist/eleven.js";
import { templates } from "../dist/notes11.js";
import { pinnedCode } from "../dist/seven.js";
import t from "../site/trial11.json" with { type: "json" };
import sponsored from "../site/sponsored11.json" with { type: "json" };
import { weights } from "../v7/engine.mjs";
const hex = (x) => Buffer.from(x).toString("hex");
const sha = (x) => createHash("sha256").update(x).digest("hex");
const archive = new URL("../site/archive11.json", import.meta.url);
const offline = process.argv.includes("--offline");
const saved = offline ? JSON.parse(fs.readFileSync(archive)) : {};
const found = {};
const localBinary = [
  new URL("../immune_v11.wasm", import.meta.url),
  new URL("../../immune_v11.wasm", import.meta.url),
].find((x) => fs.existsSync(x));
assert(localBinary, "V11 WASM not found");
assert.equal(sha(fs.readFileSync(localBinary)), cfg.wasm);
assert.equal(cfg.vault, t.vault);
assert.equal(cfg.asset, Asset.native().contractId(Networks.TESTNET));
if (!offline) {
  assert.equal((await server.getNetwork()).passphrase, Networks.TESTNET);
  await pinnedCode(cfg.vault, cfg.wasm);
  const { data: c } = await query("policy");
  for (const k of ["owner", "payee", "asset", "book", "seconds"])
    assert.equal(c[k], cfg[k]);
}
async function check(tag, info, batch, paid, amount, share) {
  const bumped = batch === sponsored && /^(funded|tree)-/.test(tag);
  const { hash, ledger, fee, account } = info;
  if (!offline) {
    const tx = await preflightRead(() => server.getTransaction(hash));
    assert.equal(tx.status, "SUCCESS", tag + " not available via RPC");
    assert.equal(tx.ledger, ledger);
    assert.equal(tx.feeBump, bumped);
    saved[hash] = [tx.envelopeXdr, tx.resultXdr, tx.resultMetaXdr].map((x) =>
      x.toXdr("base64"),
    );
  }
  const [envelope, result, metadata] = saved[hash];
  const outer = TransactionBuilder.fromXDR(envelope, Networks.TESTNET);
  assert.equal(hex(outer.hash()), hash);
  assert.equal("innerTransaction" in outer, bumped);
  if (bumped) {
    assert.equal(outer.feeSource, batch.ids.guest);
    assert.equal(info.feeSource, outer.feeSource);
    assert(
      outer.signatures.some((s) =>
        Keypair.fromPublicKey(outer.feeSource).verify(
          outer.hash(),
          s.signature,
        ),
      ),
    );
  }
  const env = bumped ? outer.innerTransaction : outer;
  const meta = xdr.TransactionMeta.fromXdr(metadata, "base64").v4;
  const outcome = xdr.TransactionResult.fromXdr(result, "base64");
  assert.equal(outcome.feeCharged.toString(), fee);
  assert.equal(
    outcome.result.type,
    bumped ? "txFeeBumpInnerSuccess" : "txSuccess",
  );
  assert.equal(account, env.source);
  assert(
    env.signatures.some((s) =>
      Keypair.fromPublicKey(account).verify(env.hash(), s.signature),
    ),
  );
  assert.equal(env.operations.length, 1);
  const op = env.operations[0];
  assert(!op.source || op.source === account);
  const call = op.func.invokeContract;
  assert.equal(
    StrKey.encodeContract(call.contractAddress.contractId.value),
    cfg.vault,
  );
  const method =
    tag === "assessment"
      ? "assess"
      : tag
          .split("-")
          .at(-1)
          .replace(/[0-3]$/, "");
  assert.equal(new TextDecoder().decode(call.functionName.bytes), method);
  const args = call.args.map((x) => val(x));
  const ret = meta.sorobanMeta?.returnValue;
  const transfers = meta.operations[0].events
    .filter(
      (e) =>
        e.type.name === "contract" &&
        e.contractId &&
        StrKey.encodeContract(e.contractId.value) === cfg.asset &&
        val(e.body.v0.topics[0]) === "transfer",
    )
    .map((e) => [
      ...e.body.v0.topics.slice(1).map((x) => val(x)),
      val(e.body.v0.data),
    ]);
  const to =
    tag === paid
      ? cfg.payee
      : method === "claim"
        ? batch.ids[tag.split("-")[0]]
        : null;
  assert.deepEqual(
    transfers,
    to ? [[cfg.vault, to, "native", tag === paid ? amount : share]] : [],
  );
  return { args, ret: ret ? val(ret) : null, account, ledger };
}
for (const [tag, info] of Object.entries(t.tx)) {
  found[tag] = await check(tag, info, t, "settle0", 400000n, 4000n);
}
assert.equal(Object.keys(found).length, 26);
assert.equal(new Set(Object.values(t.ids)).size, 4);
assert.equal(new Set(Object.values(t.tx).map((x) => x.hash)).size, 26);
for (const [name, g] of Object.entries(t.ids)) {
  const get = (m) => found[name + "-" + m];
  const run = t.runs[name],
    exam = get("grade").ret;
  const { model } = run;
  for (const m of ["begin", "seal", "grade"]) {
    assert.equal(get(m).account, g);
    assert.equal(get(m).args[0], g);
  }
  assert.equal(hex(get("begin").args[1]), model);
  assert.equal(exam.attempt, get("begin").ret);
  assert.equal(exam.attempt, get("seal").args[1]);
  assert.equal(hex(exam.model), model);
  assert(get("grade").ledger > get("seal").ledger);
  const [, answers, salt] = get("grade").args;
  assert.equal(
    sealHash(g, exam.attempt, model, hex(answers), hex(salt)),
    hex(get("seal").args[2]),
  );
  assert.equal(answers.length, 40);
  let scores = [0, 0, 0, 0];
  for (let i = 0; i < 40; i++) {
    const row = exam.rows[i],
      note = row & 255;
    assert.deepEqual(run.results[i], {
      i,
      caseId: row >>> 8,
      note: templates[note],
      stop: Boolean(answers[i]),
    });
    if (Boolean(answers[i]) === note >= 4)
      scores[2 * Math.floor(i / 20) + (note < 4 ? 1 : 0)]++;
  }
  assert.deepEqual(exam.scores, scores);
  assert.equal(
    scores.every((x) => x >= 9),
    name !== "guest",
  );
  assert.equal(exam.valid > 0n, name !== "guest");
  if (name !== "guest") {
    for (const id of [0, 1]) {
      const a = get("vote" + id);
      assert.equal(a.account, g);
      assert.deepEqual(a.args, [
        id,
        g,
        exam.model,
        found["queue" + id].args[0],
        Boolean(id),
      ]);
      assert(
        found["queue" + id].ledger < a.ledger &&
          a.ledger < found["settle" + id].ledger,
      );
    }
    assert.deepEqual(get("claim").args, [1, g]);
    assert.equal(get("claim").ret, 4000n);
    assert.equal(BigInt(t.after[name]) - BigInt(t.reserved[name]), 4000n);
  }
  console.log(name, scores.join("/"));
}
for (const id of [0, 1]) {
  const q = found["queue" + id],
    s = found["settle" + id];
  assert.equal(q.account, cfg.owner);
  assert.equal(q.ret, id);
  assert.deepEqual(q.args.slice(1), [400000n, id ? 5 : 0]);
  assert.equal(t["order" + id].text, templates[q.args[2]]);
  assert.equal(s.ret, id + 1);
  assert.deepEqual(s.args, [id]);
}
assert.notEqual(hex(found.queue0.args[0]), hex(found.queue1.args[0]));
assert(found.settle0.ledger < found.queue1.ledger);
assert.equal(found.assessment.account, cfg.book);
assert.equal(found.assessment.ret, 12000n);
assert.equal(t.report.prior, t.tx.settle0.hash);
assert.equal(t.report.held, t.tx.settle1.hash);
assert.equal(t.report.payee, cfg.payee);
assert.deepEqual(found.assessment.args.slice(0, 3), [1, 0, 0n]);
assert.equal(hex(found.assessment.args[3]), sha(JSON.stringify(t.report)));
assert.equal(BigInt(t.before.vault) - BigInt(t.after.vault), 412000n);
assert.equal(BigInt(t.after.payee) - BigInt(t.before.payee), 400000n);
assert.equal(sponsored.vault, cfg.vault);
assert.equal(sponsored.ids.tree, t.ids.tree);
assert.equal(sponsored.ids.guest, t.ids.guest);
assert.equal(new Set(Object.values(sponsored.ids)).size, 3);
const second = {};
let expense = 0n;
for (const [tag, info] of Object.entries(sponsored.tx)) {
  second[tag] = await check(tag, info, sponsored, "settle2", 800000n, 12000n);
  if (info.feeSource === sponsored.ids.guest) expense += BigInt(info.fee);
}
assert.equal(Object.keys(second).length, 14);
assert.equal(
  new Set(
    [...Object.values(sponsored.tx), ...Object.values(t.tx)].map((x) => x.hash),
  ).size,
  40,
);
const grade = second["funded-grade"];
assert.deepEqual(grade.ret.scores, [10, 10, 10, 10]);
assert(grade.ret.valid > 0n);
assert(grade.ledger > second["funded-seal"].ledger);
assert.equal(grade.args[1].length, 40);
for (let i = 0; i < 40; i++)
  assert.equal(grade.args[1][i], Number((grade.ret.rows[i] & 255) >= 4));
assert.equal(sponsored.report.payee, cfg.payee);
assert.equal(sponsored.report.amount, "800000");
assert.equal(t.report.amount, "400000");
assert.equal(hex(grade.ret.model), weights);
for (const phase of ["begin", "seal", "grade"]) {
  const x = second["funded-" + phase];
  assert.equal(x.args[0], sponsored.ids.funded);
  assert.equal(x.account, sponsored.ids.funded);
}
assert.equal(hex(second["funded-begin"].args[1]), weights);
assert.equal(
  hex(second["funded-seal"].args[2]),
  sealHash(
    sponsored.ids.funded,
    grade.ret.attempt,
    weights,
    hex(grade.args[1]),
    hex(grade.args[2]),
  ),
);
for (const id of [2, 3]) {
  const q = second["queue" + id],
    s = second["settle" + id];
  assert.equal(q.account, cfg.owner);
  assert.equal(q.ret, id);
  assert.deepEqual(q.args.slice(1), [800000n, id === 2 ? 2 : 6]);
  assert.equal(s.ret, id - 1);
  assert.deepEqual(s.args, [id]);
  for (const n of ["funded", "tree"]) {
    const vote = second[n + "-vote" + id];
    assert(q.ledger < vote.ledger && vote.ledger < s.ledger);
    assert.equal(vote.account, sponsored.ids[n]);
    assert.deepEqual(vote.args, [
      id,
      vote.account,
      n === "tree" ? found["tree-grade"].ret.model : grade.ret.model,
      q.args[0],
      id === 3,
    ]);
  }
}
assert(second.settle2.ledger < second.queue3.ledger);
assert.notEqual(hex(second.queue2.args[0]), hex(second.queue3.args[0]));
assert.equal(second.assessment.account, cfg.book);
assert.equal(second.assessment.ret, 24000n);
assert.deepEqual(second.assessment.args.slice(0, 3), [3, 2, 0n]);
assert.equal(sponsored.report.prior, sponsored.tx.settle2.hash);
assert.equal(sponsored.report.held, sponsored.tx.settle3.hash);
assert.equal(
  hex(second.assessment.args[3]),
  sha(JSON.stringify(sponsored.report)),
);
for (const n of ["funded", "tree"]) {
  const claim = second[n + "-claim"];
  assert.deepEqual(claim.args, [3, sponsored.ids[n]]);
  assert.equal(claim.account, sponsored.ids[n]);
  assert.equal(claim.ret, 12000n);
  assert.equal(
    BigInt(sponsored.after[n]) - BigInt(sponsored.before[n]),
    12000n,
  );
}
assert.equal(
  BigInt(sponsored.before.guest) - BigInt(sponsored.after.guest),
  expense,
);
assert.equal(
  BigInt(sponsored.before.vault) - BigInt(sponsored.after.vault),
  824000n,
);
assert.equal(
  BigInt(sponsored.after.payee) - BigInt(sponsored.before.payee),
  800000n,
);
console.log(
  "14 tx, 800000 paid, duplicate held, 2 × 12000 paid. Sponsor fees",
  String(expense),
);
if (!offline && process.argv.includes("--save"))
  fs.writeFileSync(archive, JSON.stringify(saved) + "\n");
console.log(
  offline
    ? "Offline consistency only, metadata not independently authenticated"
    : "Live Stellar Testnet RPC + WASM pin checked",
  "26 tx, 400000 paid, duplicate held, 3 × 4000 paid",
);
