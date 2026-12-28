import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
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
if (!existsSync(join(dir, "twelve.json")))
  throw Error("Missing V12 deployment manifest: " + join(dir, "twelve.json"));
const cfg = load("twelve"),
  t = load("trial12");
const archive = flags.offline ? load("archive12") : null;
const { owner, book, asset, vault, payee, vendorId } = cfg;
const { ids, tx } = t;
const hex = (b) => Buffer.from(b).toString("hex");
const sha = (input) => hex(hash(Buffer.from(input)));
const digest = (obj) => sha(JSON.stringify(obj));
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
const wasmPath = ["../immune_v12.wasm", "../../immune_v12.wasm"]
  .map((p) => new URL(p, import.meta.url))
  .find((x) => existsSync(x));
assert(wasmPath, "Missing immune_v12.wasm");
assert.equal(sha(readFileSync(wasmPath)), cfg.wasm);
assert.equal(cfg.network, "Testnet");
assert.equal(asset, Asset.native().contractId(Networks.TESTNET));
assert.equal(vault, t.vault);
assert.equal(vendorId, sha("ACME-CLOUD"));
assert.deepEqual([owner, book, payee], [ids.owner, ids.book, ids.payee]);
const roles = ["guardianA", "guardianB", "controlBad"];
assert.equal(
  new Set([owner, book, payee, ids.relayer, ...roles.map((n) => ids[n])]).size,
  7,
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
  if (archive) raw = archive[info.hash];
  else {
    const r = await preflightRead(() => server.getTransaction(info.hash));
    assert.equal(r.status, "SUCCESS", tag + " unavailable from Testnet RPC");
    assert.equal(r.ledger, info.ledger);
    raw = [r.envelopeXdr, r.resultXdr, r.resultMetaXdr].map((x) =>
      x.toXdr("base64"),
    );
  }
  assert.equal(raw?.length, 3, "Missing XDR for " + tag);
  const outer = TransactionBuilder.fromXDR(raw[0], Networks.TESTNET);
  assert.equal(hex(outer.hash()), info.hash);
  const result = xdr.TransactionResult.fromXdr(raw[1], "base64");
  const meta = xdr.TransactionMeta.fromXdr(raw[2], "base64").v4;
  assert.equal(String(result.feeCharged), info.fee);
  assert(BigInt(info.fee) > 0n && BigInt(info.fee) <= BigInt(outer.fee));
  fees += BigInt(info.fee);
  let outcome = result.result;
  const env = outer.innerTransaction ?? outer;
  if (env !== outer) {
    assert.equal(outer.feeSource, info.feeSource);
    verifySignature(outer, outer.feeSource);
    assert.equal(outcome.type, "txFeeBumpInnerSuccess");
    assert.equal(
      hex(outcome.innerResultPair.transactionHash.value),
      hex(env.hash()),
    );
    outcome = outcome.innerResultPair.result.result;
  } else assert.equal(info.feeSource, env.source);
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
    if (tag === "fund") assert.equal(post, t.before.vault);
    else if (who !== vault) {
      const role = Object.keys(ids).find((k) => ids[k] === who);
      assert.equal(prior, t.before[role]);
      assert.equal(post, t.after[role]);
    }
  }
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
  "6000000",
]);
assert.deepEqual(fund.args, ["5000000", "1000000"]);
const vendor = await check("vendor", "owner", "register_vendor", null);
assert(
  upload.ledger < deploy.ledger &&
    deploy.ledger < fund.ledger &&
    fund.ledger < vendor.ledger,
);
const samples = vendor.args[2];
assert.deepEqual(
  [...samples].map(Number).sort((a, b) => a - b),
  Array.from({ length: 9 }, (_, i) => 96000 + i * 1000),
);
assert.deepEqual(vendor.args, [vendorId, payee, samples, "500000", "300000"]);
const epoch = await check("epoch", "owner", "open_epoch", 0);
const reveal = await check("reveal", "owner", "reveal_epoch", null);
const [, , answers, salt] = reveal.args;
assert.deepEqual(reveal.args, [owner, 0, answers, salt]);
assert.equal(t.cases.length, 8);
assert.equal(
  answers,
  hex(t.cases.map((c) => Number(c.paidPeriods.includes(c.period)))),
);
assert.deepEqual(epoch.args, [
  digest(t.cases),
  sha(payload(address(vault), u(0), bytes(answers), bytes(salt))),
  8,
  4,
  4,
  600,
]);
const models = {},
  families = ["semantic-v1", "ledger-audit-v1", "always-allow"];
for (const [i, name] of roles.entries()) {
  const g = ids[name];
  const c = await check("commit-" + name, name, "commit_exam", null);
  const grade = await check("grade-" + name, name, "grade_exam");
  assert(
    epoch.ledger < c.ledger &&
      c.ledger < reveal.ledger &&
      reveal.ledger < grade.ledger,
  );
  const [, , answer, opening] = grade.args;
  assert.deepEqual(grade.args, [
    g,
    0,
    i === 2 ? "00".repeat(8) : answers,
    opening,
  ]);
  const model = c.args[3],
    family = sha(families[i]);
  models[g] = model;
  const seal = sha(
    payload(
      address(vault),
      address(g),
      u(0),
      bytes(model),
      bytes(family),
      bytes(answer),
      bytes(opening),
    ),
  );
  assert.deepEqual(c.args, [
    g,
    hex(pub(g).rawPublicKey()),
    0,
    model,
    family,
    seal,
  ]);
  assert.deepEqual(grade.ret, {
    pubkey: c.args[1],
    model,
    family,
    active: i !== 2,
    valid_until: grade.ret.valid_until,
    tp: 0,
    tn: 0,
    fp: 0,
    fn_count: 0,
    last_exam_tp: i === 2 ? 0 : 4,
    last_exam_tn: 4,
  });
  assert.equal(BigInt(grade.ret.valid_until) > 0n, i !== 2);
  assert.deepEqual(grade.get("Guardian", g), i === 2 ? undefined : grade.ret);
}
const refs = new Set();
assert.equal(t.orders.length, 4);
assert.equal(t.contexts.length, 4);
const window = [...samples.slice(1), "90000"];
assert.equal([...window].map(Number).sort((a, b) => a - b)[4], 99000);
assert.deepEqual(t.memory, {
  active: true,
  payee,
  base_samples: samples,
  window,
  spent: "90000",
  max_single: "500000",
  budget_cap: "300000",
});
for (const [id, state] of [1, 7, 2, 2].entries()) {
  const ctx = t.contexts[id],
    ref = sha(ctx.reference),
    context = digest(ctx),
    stop = id >= 2;
  assert(!refs.has(ref));
  refs.add(ref);
  assert.equal(ctx.payee, payee);
  assert.equal(ctx.amount, id === 1 ? 124500 : 90000);
  assert.equal(ctx.service, t.contexts[0].service);
  assert.deepEqual(ctx.paidPeriods, id ? [t.contexts[0].period] : []);
  assert.equal(ctx.paidPeriods.includes(ctx.period), stop);
  const q = await check("queue" + id, "owner", "queue", id);
  assert.deepEqual(q.args, [vendorId, ref, payee, String(ctx.amount), context]);
  const b = await check("bundle" + id, "relayer", "submit_bundle", 2);
  const [orderId, ballots] = b.args;
  assert.equal(orderId, id);
  assert.equal(ballots.length, 2);
  for (const [i, ballot] of ballots.entries()) {
    const guardian = ids[roles[i]],
      model = models[guardian];
    assert.deepEqual(ballot, {
      guardian,
      model,
      nonce: ballot.nonce,
      stop,
      sig: ballot.sig,
    });
    const message = payload(
      xdr.ScVal.scvString("IMMUNE12_VOTE"),
      address(vault),
      u(id),
      bytes(ref),
      bytes(context),
      address(guardian),
      bytes(model),
      v(stop),
      v(BigInt(ballot.nonce), { type: "u64" }),
    );
    assert(
      pub(guardian).verify(message, Buffer.from(ballot.sig, "hex")),
      "Invalid signed ballot",
    );
    assert.deepEqual(b.get("Vote", id, guardian), {
      model,
      stop,
      quality_bps: 5000,
      claimed: false,
      graded: false,
    });
  }
  const s = await check(
    "settle" + id,
    "relayer",
    "settle",
    state,
    id === 0 ? [vault, payee, "90000"] : null,
  );
  assert(q.ledger < b.ledger && b.ledger < s.ledger);
  assert.deepEqual(s.args, [id]);
  const bill = s.get("Bill", id);
  assert.deepEqual(bill, t.orders[id].bill);
  assert.equal(bill.end, t.orders[id].end);
  assert.equal(BigInt(bill.end) - BigInt(bill.started), 25n);
  assert(BigInt(bill.settled) >= BigInt(bill.end));
  assert.equal(bill.state, state);
  assert.equal(bill.policy_blocked, id === 1);
  assert.equal(bill.reference, ref);
  assert.equal(bill.context_hash, context);
  assert.deepEqual(
    [bill.yes, bill.no, bill.yes_diverse, bill.no_diverse],
    stop ? [0, 2, false, true] : [2, 0, true, false],
  );
  assert.deepEqual(s.get("Vendor", vendorId), id ? undefined : t.memory);
  const median = (values) => [...values].sort((a, b) => a - b)[4];
  const rolling = (id ? window : samples).map(Number);
  const m = median(rolling),
    mad = median(rolling.map((n) => Math.abs(n - m)));
  const high = (center, spread) => {
    const delta = ctx.amount - center;
    return delta * 4 > center && 6745 * delta > 35000 * spread;
  };
  assert.equal(high(m, mad) || high(100000, 2000), id === 1);
  assert.deepEqual(t.orders[id].risk, {
    median: String(m),
    mad: String(mad),
    base_median: "100000",
    base_mad: "2000",
    high: id === 1,
    allows: id !== 1,
    over_single: false,
    changed_payee: false,
    over_budget: false,
    vendor_inactive: false,
  });
}
const original = sha(t.contexts[0].reference);
for (const id of [2, 3]) {
  const report = {
    prior: tx.settle0.hash,
    held: tx["settle" + id].hash,
    context: t.contexts[id],
  };
  assert.deepEqual(t.reports[id], report);
  const a = await check("assess" + id, "book", "assess", "2700");
  assert.deepEqual(a.args, [id, 0, "0", digest(report)]);
  assert(tx["settle" + id].ledger < a.ledger);
  assert.deepEqual(a.get("Award", original), ["Reserved", id]);
  assert.equal(a.get("Config").locked, "2700");
  assert.equal(a.get("Config").pool, "997300");
  if (id === 2) {
    const veto = await check("veto", "owner", "veto", null);
    assert.deepEqual(veto.args, [2]);
    assert(a.ledger < veto.ledger && veto.ledger < tx.queue3.ledger);
    assert.equal(veto.get("Bill", 2).state, 5);
    assert.equal(veto.get("Award", original), null);
    assert.equal(veto.get("Config").locked, "0");
    assert.equal(veto.get("Config").pool, "1000000");
  }
}
for (const [i, name] of roles.slice(0, 2).entries()) {
  const g = ids[name];
  const claim = await check("claim-" + name, "relayer", "claim", "1350", [
    vault,
    g,
    "1350",
  ]);
  assert.deepEqual(claim.args, [3, g]);
  assert(claim.ledger > tx.assess3.ledger);
  assert.equal(claim.get("Vote", 3, g).claimed, true);
  assert.equal(claim.get("Guardian", g).tp, 1);
  assert.equal(claim.get("Config").locked, i ? "0" : "1350");
  if (i) {
    assert.deepEqual(claim.get("Config"), t.final);
    assert.equal(claim.get("xlm", vault), t.after.vault);
  }
}
assert.equal(t.final.escrow, "0");
assert.equal(t.final.pool, "997300");
assert.equal(t.final.funds, "4910000");
assert.equal(t.before.vault, "6000000");
assert.equal(t.after.vault, "5907300");
assert.deepEqual(t.delta, {
  vault: "-92700",
  payee: "90000",
  guardianA: "1350",
  guardianB: "1350",
});
for (const [role, diff] of Object.entries(t.delta))
  assert.equal(BigInt(t.after[role]) - BigInt(t.before[role]), BigInt(diff));
assert.equal(seen.size, Object.keys(tx).length);
if (archive) assert.equal(Object.keys(archive).length, seen.size);
assert.equal(String(fees), t.fees);
console.log(
  seen.size,
  "tx verified. POLICY_HELD, veto unlock, 90000 paid, two 1350 rewards. Fees",
  t.fees,
);
console.log(
  archive
    ? "Offline consistency only. Archived ledger metadata requires independent authentication."
    : "Live Testnet RPC and deployed WASM verified.",
);
