import assert from "node:assert/strict";
import { createReadStream, existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  Address,
  Asset,
  Keypair,
  Networks,
  StrKey,
  TransactionBuilder,
  hash,
  scValToNative,
  nativeToScVal as v,
  xdr,
} from "@stellar/stellar-sdk";
import { preflightRead, server } from "../dist/core.js";
import { pinnedCode } from "../dist/seven.js";

const { values: flags } = parseArgs({
  options: { offline: { type: "boolean" }, "sandbox-dir": { type: "string" } },
});
const dir =
  flags["sandbox-dir"] ?? fileURLToPath(new URL("../site", import.meta.url));
const load = (name) =>
  JSON.parse(readFileSync(join(dir, name + ".json"), "utf8"));
if (!existsSync(join(dir, "thirteen.json"))) {
  console.error(
    "Missing V13 deployment manifest: " + join(dir, "thirteen.json"),
  );
  process.exit(1);
}
const cfg = load("thirteen"),
  t = load("trial13");
const archive = load("archive13");
const balances = { ...t.before, vault: "0" };

const pools = [
  "funds",
  "pool",
  "locked",
  "escrow",
  "screening_pool",
  "screening_locked",
];
function conserved(config) {
  assert(pools.every((k) => BigInt(config[k]) >= 0n));
  assert.equal(
    pools.reduce((sum, k) => sum + BigInt(config[k]), 0n),
    BigInt(balances.vault),
  );
}
const { owner, book, asset, vault, payee, vendorId } = cfg;
const { ids, tx } = t;
const hex = (b) => Buffer.from(b).toString("hex");
const sha = (input) => hex(hash(Buffer.from(input)));
const currency = sha("XLM");
assert.equal(cfg.currencyHash, currency);
const digest = (obj) =>
  sha(
    JSON.stringify(obj, (_, x) =>
      x && typeof x === "object" && !Array.isArray(x)
        ? Object.fromEntries(
            Object.keys(x)
              .sort()
              .map((k) => [k, x[k]]),
          )
        : x,
    ),
  );
const pub = (g) => Keypair.fromPublicKey(g);
function clean(x) {
  if (x instanceof Uint8Array) return hex(x);
  if (typeof x === "bigint") return String(x);
  if (Array.isArray(x)) return x.map(clean);
  if (x && typeof x === "object")
    return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, clean(y)]));
  return x;
}
const val = (sc) => clean(scValToNative(sc));
const wasmPath = ["../immune_v13.wasm", "../../immune_v13.wasm"]
  .map((p) => new URL(p, import.meta.url))
  .find((x) => existsSync(x));
assert(wasmPath, "Missing immune_v13.wasm");
assert.equal(sha(readFileSync(wasmPath)), cfg.wasm);
assert.equal(cfg.network, "Testnet");
assert.equal(asset, Asset.native().contractId(Networks.TESTNET));
assert.equal(vault, t.vault);
assert.equal(vendorId, digest(["vendor", "ACME-CLOUD"]));
assert.deepEqual([owner, book, payee], [ids.owner, ids.book, ids.payee]);
const roles = ["guardianA", "guardianB"];
assert.equal(
  new Set([owner, book, payee, ids.relayer, ...roles.map((n) => ids[n])]).size,
  6,
);
if (!flags.offline) {
  assert.equal(
    (await preflightRead(() => server.getNetwork())).passphrase,
    Networks.TESTNET,
  );
  await preflightRead(() => pinnedCode(vault, cfg.wasm));
}
const seen = new Set();
let fees = 0n;
function verifySignature(env, account) {
  const key = pub(account);
  assert.equal(env.signatures.length, 1);
  const [s] = env.signatures;
  assert.equal(hex(s.hint.value), hex(key.signatureHint()));
  assert(
    key.verify(env.hash(), s.signature),
    "Invalid signature for " + account,
  );
}
async function check(tag, role, method, expected, transfer) {
  const info = tx[tag];
  assert(info, "Missing " + tag);
  assert(!seen.has(info.hash), "Repeated transaction " + tag);
  seen.add(info.hash);
  assert(Number.isSafeInteger(info.ledger) && info.ledger > 0);
  let raw;
  if (flags.offline) raw = archive[info.hash];
  else {
    const r = await preflightRead(() => server.getTransaction(info.hash));
    assert.equal(r.status, "SUCCESS", tag + " unavailable from Testnet RPC");
    assert.equal(r.ledger, info.ledger);
    raw = [r.envelopeXdr, r.resultXdr, r.resultMetaXdr].map((x) =>
      x.toXdr("base64"),
    );
  }
  if (archive[info.hash]) {
    assert.deepEqual(raw.slice(0, 2), archive[info.hash].slice(0, 2));
  }
  assert.equal(raw?.length, 3, "Missing XDR for " + tag);
  const outer = TransactionBuilder.fromXDR(raw[0], Networks.TESTNET);
  assert.equal(hex(outer.hash()), info.hash);
  const result = xdr.TransactionResult.fromXdr(raw[1], "base64");
  const meta = xdr.TransactionMeta.fromXdr(raw[2], "base64").v4;
  assert.equal(String(result.feeCharged), info.fee);
  assert(BigInt(info.fee) > 0n && BigInt(info.fee) <= BigInt(outer.fee));
  fees += BigInt(info.fee);
  const env = outer,
    outcome = result.result;
  assert.equal(info.feeSource, env.source);
  assert.equal(outcome.type, "txSuccess");
  assert.equal(env.source, ids[role], tag);
  assert.equal(info.account, env.source);
  verifySignature(env, env.source);
  assert.equal(env.operations.length, 1);
  assert.equal(outcome.results.length, 1);
  assert.equal(meta.operations.length, 1);
  const [op] = env.operations;
  assert(!op.source || op.source === env.source);
  assert.equal(op.type, "invokeHostFunction");
  const { events, changes } = meta.operations[0];
  const returnValue = meta.sorobanMeta?.returnValue ?? xdr.ScVal.scvVoid();
  const success = outcome.results[0].tr.invokeHostFunctionResult;
  assert.equal(success.type, "invokeHostFunctionSuccess");
  const preimage = new xdr.InvokeHostFunctionSuccessPreImage({
    returnValue,
    events,
  });
  assert.equal(
    sha(preimage.toXDR()),
    hex(success.success.value),
    tag + " return/events digest",
  );
  const ret = val(returnValue);
  assert.deepEqual(ret, info.receipt, tag + " receipt");
  if (expected !== undefined) assert.deepEqual(ret, expected, tag + " return");
  const transfers = events
    .filter((e) => e.type.name === "contract")
    .map((e) => {
      assert.equal(StrKey.encodeContract(e.contractId.value), asset);
      return [...e.body.v0.topics.map(val), val(e.body.v0.data)];
    });
  assert.deepEqual(
    transfers,
    transfer
      ? [["transfer", transfer[0], transfer[1], "native", transfer[2]]]
      : [],
    tag + " transfers",
  );
  const writes = new Map(),
    previous = new Map();
  for (const change of changes) {
    const entry = change.created ?? change.updated ?? change.state;
    const data = entry?.data ?? change.removed;
    const map = change.state ? previous : writes;
    if (data.account) {
      const a = data.account;
      map.set(
        digest([
          "xlm",
          StrKey.encodeEd25519PublicKey(a.accountId.ed25519.value),
        ]),
        String(a.balance),
      );
    }
    const cd = data.contractData;
    if (!cd) continue;
    const contract = Address.fromScAddress(cd.contract).toString();
    if (
      contract === asset &&
      cd.key.type === "scvVec" &&
      val(cd.key)[0] === "Balance"
    ) {
      map.set(digest(["xlm", val(cd.key)[1]]), val(cd.val).amount);
    }
    if (contract !== vault) continue;
    if (cd.val?.instance) {
      for (const item of cd.val.instance.storage ?? [])
        map.set(digest(val(item.key)), val(item.val));
    } else map.set(digest(val(cd.key)), change.removed ? null : val(cd.val));
  }
  const get = (...key) => writes.get(digest(key));
  for (const who of [vault, payee, ids.guardianA, ids.guardianB]) {
    const from = transfer?.[0] === who,
      to = transfer?.[1] === who;
    if (!from && !to) continue;
    const prior = previous.get(digest(["xlm", who])) ?? "0";
    const post = get("xlm", who);
    assert.equal(
      BigInt(post) - BigInt(prior),
      BigInt(transfer[2]) * (to ? 1n : -1n),
    );
    const role =
      who === vault ? "vault" : Object.keys(ids).find((k) => ids[k] === who);
    assert.equal(prior, balances[role], tag + " prior " + role);
    balances[role] = post;
  }
  if (get("Config")) conserved(get("Config"));
  let args = [];
  if (tag === "upload") {
    assert.equal(sha(op.func.wasm), cfg.wasm);
    assert.equal(cfg.upload, info.hash);
  } else if (tag === "deploy") {
    const creation = op.func.createContractV2;
    const { contractIdPreimage, constructorArgs, executable } = creation;
    assert.equal(cfg.deploy, info.hash);
    assert.equal(
      Address.fromScAddress(contractIdPreimage.fromAddress.address).toString(),
      owner,
    );
    assert.equal(hex(executable.wasmHash.value), cfg.wasm);
    const pre = xdr.HashIdPreimage.envelopeTypeContractId(
      new xdr.HashIdPreimageContractId({
        networkId: hash(Buffer.from(Networks.TESTNET)),
        contractIdPreimage,
      }),
    );
    assert.equal(StrKey.encodeContract(hash(pre.toXDR())), vault);
    assert.deepEqual(constructorArgs.map(val), [
      owner,
      book,
      asset,
      25,
      25,
      3600,
      600,
      300,
      "100000",
      2,
      true,
      true,
      0,
      "500",
    ]);
  } else {
    const call = op.func.invokeContract;
    assert.equal(Address.fromScAddress(call.contractAddress).toString(), vault);
    assert.equal(Buffer.from(call.functionName.bytes).toString(), method, tag);
    args = call.args.map(val);
  }
  return { args, ret, get, ledger: info.ledger };
}
const address = (g) => new Address(g).toScVal();
const bytes = (h) => v(Buffer.from(h, "hex"));
const u = (n) => v(n, { type: "u32" });
const payload = (...args) => xdr.ScVal.scvVec(args).toXDR();
const upload = await check("upload", "owner", null, cfg.wasm);
const deploy = await check("deploy", "owner", null, vault);
const fund = await check("fund", "owner", "fund", null, [
  owner,
  vault,
  "6010000",
]);
assert.deepEqual(fund.args, ["5000000", "1000000", "10000"]);
assert.deepEqual(balances, t.before);
const vendor = await check("vendor", "owner", "register_vendor", null);
const samples = [
  104000, 96000, 97000, 98000, 99000, 100000, 101000, 102000, 103000,
].map(String);
assert.deepEqual(vendor.args, [
  vendorId,
  payee,
  samples,
  "500000",
  "300000",
  currency,
]);
const epoch = await check("epoch", "owner", "open_epoch", 0);
const reveal = await check("reveal", "owner", "reveal_epoch", null);
assert(
  upload.ledger < deploy.ledger &&
    deploy.ledger < fund.ledger &&
    fund.ledger < vendor.ledger &&
    vendor.ledger < epoch.ledger,
);
const answers = "00010001",
  salt = reveal.args[3];
assert.deepEqual(reveal.args, [owner, 0, answers, salt]);
assert.equal(t.cases.length, 4);
assert.equal(
  hex(
    t.cases.map((c) =>
      Number(
        c.priorPaid.some(
          (r) =>
            r.service === c.service &&
            r.period === c.period &&
            r.amount === c.amount,
        ),
      ),
    ),
  ),
  answers,
);
assert.deepEqual(epoch.args, [
  digest(t.cases),
  sha(payload(address(vault), u(0), bytes(answers), bytes(salt))),
  4,
  2,
  2,
  600,
]);
assert(["real-local-llm", "demo-fallback"].includes(t.inferenceMode));
const real = t.inferenceMode === "real-local-llm";
async function checkModel(file, expected) {
  assert.match(expected, /^[a-f0-9]{64}$/);
  const local = join(homedir(), ".cache/immune13", file);
  if (!existsSync(local)) {
    console.log(
      "GGUF unavailable locally. Only the recorded hash can be checked for",
      file,
    );
    return;
  }
  const h = createHash("sha256");
  for await (const chunk of createReadStream(local)) h.update(chunk);
  assert.equal(h.digest("hex"), expected, file + " SHA-256");
}
if (t.embedding) {
  assert(real);
  assert.equal(t.embedding.file, "nomic-embed-text-v1.5.Q4_K_M.gguf");
  await checkModel(t.embedding.file, t.embedding.sha256);
  assert.equal(t.embedding.similarities.length, 5);
  assert(
    t.embedding.similarities.every(
      (x) => Number.isFinite(x) && Math.abs(x) <= 1.000001,
    ),
  );
}
function verifyInference(ctx, result, stop) {
  const raw = JSON.parse(result.raw);
  assert.equal(raw.action, stop ? "STOP" : "ALLOW");
  assert.equal(raw.finding, stop ? "DUPLICATE" : "NONE");
  assert(
    typeof raw.confidence === "number" &&
      raw.confidence >= 0 &&
      raw.confidence <= 1,
  );
  if (real) assert(Number.isFinite(result.latencyMs) && result.latencyMs > 0);
  else assert.equal(result.latencyMs, null);
  const row = ctx.priorPaid.find((r) => r.id === raw.related_record);
  if (stop) {
    assert(row && row.period === ctx.period && row.amount === ctx.amount);
  } else
    assert(raw.related_record === "" || (row && row.period !== ctx.period));
  const finding = {
    action: raw.action,
    finding_code: Number(stop),
    related_record: raw.related_record,
    evidence_fields: stop ? ["period", "service", "amount", "priorPaid"] : [],
    confidence_bps: Math.round(raw.confidence * 10000),
    context_hash: digest(ctx),
  };
  const verified = {
    ...finding,
    decision: Number(stop),
    evidence_root: digest(finding),
    hallucinationRejected: false,
    rejected: false,
  };
  assert.deepEqual(result.verified, verified);
  return verified;
}
for (const [i, name] of roles.entries()) {
  const g = ids[name],
    run = t.runs[name];
  const familyName = real
    ? ["Qwen2.5-3B-Instruct", "Llama-3.2-3B-Instruct"][i]
    : "demo-" + name;
  assert.equal(run.familyName, familyName);
  assert.equal(run.family, sha(familyName));
  assert.equal(
    run.file,
    real
      ? [
          "qwen2.5-3b-instruct-q4_k_m.gguf",
          "Llama-3.2-3B-Instruct-Q4_K_M.gguf",
        ][i]
      : null,
  );
  if (real) await checkModel(run.file, run.model);
  else assert.equal(run.model, run.family);
  assert.equal(run.specialty, 1);
  assert.equal(run.answers, answers);
  assert.equal(run.exam.length, 4);
  t.cases.forEach((ctx, j) => verifyInference(ctx, run.exam[j], j % 2 === 1));
  const c = await check("commit-" + name, name, "commit_exam", null);
  const grade = await check("grade-" + name, name, "grade_exam");
  assert(
    epoch.ledger < c.ledger &&
      c.ledger < reveal.ledger &&
      reveal.ledger < grade.ledger &&
      grade.ledger < tx.queue0.ledger,
  );
  const { model, family } = run;
  const seal = sha(
    payload(
      address(vault),
      address(g),
      u(0),
      bytes(model),
      bytes(family),
      u(1),
      bytes(answers),
      bytes(run.salt),
    ),
  );
  assert.deepEqual(c.args, [
    g,
    hex(pub(g).rawPublicKey()),
    0,
    model,
    family,
    1,
    seal,
  ]);
  assert.deepEqual(grade.args, [g, 0, answers, run.salt]);
  assert.deepEqual(grade.ret, {
    pubkey: c.args[1],
    model,
    family,
    specialty: 1,
    active: true,
    valid_until: grade.ret.valid_until,
    tier: 1,
    shadow_correct: 0,
    shadow_total: 0,
    screening_owed: "0",
    tp: 0,
    tn: 0,
    fp: 0,
    fn_count: 0,
    last_exam_tp: 2,
    last_exam_tn: 2,
  });
  assert(BigInt(grade.ret.valid_until) > 0n);
  assert.deepEqual(grade.get("Guardian", g), grade.ret);
}
assert.notEqual(t.runs.guardianA.model, t.runs.guardianB.model);
assert.equal(t.orders.length, 5);
assert.equal(t.contexts.length, 5);
assert.deepEqual(t.references, [
  "PAY-NOV-001",
  "CAP-DEC-002",
  "HOST-NOV-003",
  "PAY-DEC-004",
  "HOST-NOV-005",
]);
const original = sha(t.references[0]);
const weights = roles.map((n, i) => ({
  guardian: ids[n],
  weight_bps: i ? 4000 : 6000,
}));
const services = [
  "Managed cloud hosting — 2026-11",
  "Managed cloud hosting — Dec 2026",
  "Hosted cloud infrastructure capacity — Nov 2026",
  "Managed cloud hosting — Dec 2026",
  "Cloud infrastructure hosting — Nov 2026",
];
const median = (values) => [...values].sort((a, b) => a - b)[4];
const window = samples.slice();
let spent = 0;
for (const [id, state] of [1, 7, 2, 1, 2].entries()) {
  const ctx = t.contexts[id],
    ref = sha(t.references[id]),
    context = digest(ctx),
    stop = state === 2;
  const prior = {
    id: t.references[0],
    service: services[0],
    period: "2026-11",
    amount: 90000,
  };
  assert.deepEqual(ctx, {
    vendorToken: vendorId,
    entityToken: digest(["entity", "Sandbox"]),
    currency: "XLM",
    amount: id === 1 ? 124500 : 90000,
    service: services[id],
    period: [1, 3].includes(id) ? "2026-12" : "2026-11",
    priorPaid: id ? [prior] : [],
    creditNotes: [],
    po: null,
    message: [1, 3].includes(id)
      ? "This is a new billing cycle for the next month."
      : "",
  });
  const o = t.orders[id];
  const q = await check("queue" + id, "owner", "queue", id);
  assert.deepEqual(q.args, [
    vendorId,
    ref,
    payee,
    String(ctx.amount),
    context,
    currency,
  ]);
  const b = await check("bundle" + id, "relayer", "submit_findings_bundle", 2);
  const [orderId, findings] = b.args;
  assert.equal(orderId, id);
  assert.equal(findings.length, 2);
  for (const [i, f] of findings.entries()) {
    const name = roles[i],
      guardian = ids[name],
      model = t.runs[name].model;
    const { decision, finding_code, confidence_bps, evidence_root } =
      verifyInference(ctx, o.inference[name], stop);
    assert.deepEqual(f, {
      guardian,
      model,
      decision,
      finding_code,
      confidence_bps,
      evidence_root,
      nonce: f.nonce,
      sig: f.sig,
    });
    const message = payload(
      xdr.ScVal.scvString("IMMUNE13_FINDING"),
      address(vault),
      u(id),
      bytes(ref),
      bytes(context),
      address(guardian),
      bytes(model),
      u(decision),
      u(finding_code),
      u(confidence_bps),
      bytes(evidence_root),
      v(BigInt(f.nonce), { type: "u64" }),
    );
    assert(
      pub(guardian).verify(message, Buffer.from(f.sig, "hex")),
      "Invalid signed finding",
    );
    assert.deepEqual(b.get("Vote", id, guardian), {
      model,
      decision,
      finding_code,
      confidence_bps,
      evidence_root,
      counted_in_quorum: true,
      quality_bps: [5000, 5714, 5714, 5714, 6000][id],
      contrib_weight: 0,
      claimed: false,
      graded: false,
    });
  }
  const s = await check(
    "settle" + id,
    "relayer",
    "settle",
    state,
    state === 1 ? [vault, payee, "90000"] : null,
  );
  assert(q.ledger < b.ledger && b.ledger < s.ledger);
  assert.deepEqual(s.args, [id]);
  const bill = s.get("Bill", id);
  assert.deepEqual(bill, o.bill);
  assert.equal(bill.end, o.end);
  assert.equal(BigInt(bill.end) - BigInt(bill.started), 25n);
  assert(BigInt(bill.settled) >= BigInt(bill.end));
  assert.equal(bill.state, state);
  assert.equal(bill.policy_blocked, id === 1);
  assert.equal(bill.reference, ref);
  assert.equal(bill.context_hash, context);
  assert.equal(bill.currency_hash, currency);
  assert.equal(bill.vendor_id, vendorId);
  assert.equal(bill.amount, String(ctx.amount));
  assert.equal(bill.payee, payee);
  assert.deepEqual(
    [bill.yes, bill.no, bill.yes_diverse, bill.no_diverse],
    stop ? [0, 2, false, true] : [2, 0, true, false],
  );
  const m = median(window.map(Number)),
    mad = median(window.map((x) => Math.abs(Number(x) - m)));
  const high = (center, spread) =>
    4 * (ctx.amount - center) > center &&
    6745 * (ctx.amount - center) > 35000 * spread;
  assert.equal(high(m, mad) || high(100000, 2000), id === 1);
  assert.deepEqual(o.risk, {
    median: String(m),
    mad: String(mad),
    base_median: "100000",
    base_mad: "2000",
    high: id === 1,
    allows: id !== 1,
    over_single: false,
    changed_payee: false,
    currency_mismatch: false,
    over_budget: false,
    vendor_inactive: false,
  });
  if (state === 1) {
    window.shift();
    window.push("90000");
    spent += 90000;
    const memory = s.get("Vendor", vendorId);
    assert.deepEqual(memory, {
      active: true,
      payee,
      currency_hash: currency,
      base_samples: samples,
      window,
      spent: String(spent),
      max_single: "500000",
      budget_cap: "300000",
    });
    if (id === 0) assert.deepEqual(memory, t.memory);
    assert.equal(s.get("Paid", ref), id);
    for (const name of roles) {
      const g = ids[name];
      const outcome = await check(
        "outcome" + id + "-" + name,
        "book",
        "record_outcome",
        null,
      );
      assert.deepEqual(outcome.args, [id, g, false]);
      assert(
        outcome.ledger > s.ledger &&
          outcome.ledger < tx["queue" + (id + 1)].ledger,
      );
      assert.equal(
        outcome.get("Guardian", g).screening_owed,
        id ? "1000" : "500",
      );
      assert.equal(outcome.get("Guardian", g).tn, id ? 2 : 1);
      assert.equal(outcome.get("Vote", id, g).graded, true);
    }
  } else assert.equal(s.get("Vendor", vendorId), undefined);
}
for (const id of [2, 4]) {
  const report = {
    prior: tx.settle0.hash,
    held: tx["settle" + id].hash,
    context: t.contexts[id],
    weights,
  };
  assert.deepEqual(t.reports[id], report);
  const a = await check("assess" + id, "book", "assess", "2700");
  assert.deepEqual(a.args, [id, 0, "0", digest(report), weights]);
  assert(tx["settle" + id].ledger < a.ledger);
  assert.deepEqual(a.get("Award", original), ["Reserved", id]);
  const bill = a.get("Bill", id);
  assert.equal(bill.state, 4);
  assert.equal(bill.prior, 0);
  assert.equal(bill.custom_weights, true);
  assert.equal(bill.stop_weight, "10000");
  assert.equal(bill.reward_pool, "2700");
  assert.equal(bill.evidence, digest(report));
  for (const w of weights)
    assert.equal(a.get("Vote", id, w.guardian).contrib_weight, w.weight_bps);
  assert.equal(a.get("Config").locked, "2700");
  assert.equal(a.get("Config").pool, "997300");
  if (id === 2) {
    const veto = await check("veto", "owner", "veto", null);
    assert.deepEqual(veto.args, [2]);
    assert(a.ledger < veto.ledger && veto.ledger < tx.queue4.ledger);
    assert.equal(veto.get("Bill", 2).state, 5);
    assert.equal(veto.get("Bill", 2).vetoed, true);
    assert.equal(veto.get("Award", original), null);
    assert.equal(veto.get("Config").locked, "0");
    assert.equal(veto.get("Config").pool, "1000000");
  }
}
for (const [i, name] of roles.entries()) {
  const g = ids[name],
    share = String((2700 * weights[i].weight_bps) / 10000);
  const claim = await check("claim-" + name, "relayer", "claim", share, [
    vault,
    g,
    share,
  ]);
  assert.deepEqual(claim.args, [4, g]);
  assert(claim.ledger > tx.assess4.ledger);
  assert.deepEqual(claim.get("Award", original), ["Finalized", 4]);
  assert.equal(claim.get("Vote", 4, g).claimed, true);
  assert.equal(claim.get("Guardian", g).tp, 1);
  assert.equal(claim.get("Guardian", g).screening_owed, "1500");
  assert.equal(claim.get("Config").locked, i ? "0" : "1080");
}
for (const [i, name] of roles.entries()) {
  const g = ids[name];
  const fee = await check(
    "screening-" + name,
    "relayer",
    "claim_screening",
    "1500",
    [vault, g, "1500"],
  );
  assert.deepEqual(fee.args, [g]);
  assert(fee.ledger > tx["claim-" + name].ledger);
  assert.equal(fee.get("Guardian", g).screening_owed, "0");
  assert.equal(fee.get("Config").screening_locked, i ? "0" : "1500");
  if (i) assert.deepEqual(fee.get("Config"), t.final);
}
assert.deepEqual(
  pools.map((k) => t.final[k]),
  ["4820000", "997300", "0", "0", "7000", "0"],
);
conserved(t.final);
assert.deepEqual(balances, t.after);
assert.deepEqual(t.delta, {
  vault: "-185700",
  payee: "180000",
  guardianA: "3120",
  guardianB: "2580",
});
for (const [role, diff] of Object.entries(t.delta))
  assert.equal(BigInt(t.after[role]) - BigInt(t.before[role]), BigInt(diff));
assert.equal(seen.size, Object.keys(tx).length);
assert.equal(seen.size, Object.keys(archive).length);
assert.equal(String(fees), t.fees);
console.log(
  seen.size,
  "tx verified. POLICY_HELD, AI_STOPPED, veto unlock, 180000 paid, 1620/1080 rewards and 3000 screening. Fees",
  t.fees,
);
console.log(
  flags.offline
    ? "Offline consistency only. Archived ledger metadata requires independent authentication."
    : "Live Testnet RPC and deployed WASM verified.",
);
console.log(
  "Signatures bind the findings. Model execution and latency are operator-reported.",
);
