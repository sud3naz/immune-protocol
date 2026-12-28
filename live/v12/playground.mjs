import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  Address,
  Asset,
  Contract,
  Keypair,
  Networks,
  Operation,
  nativeToScVal as v,
  xdr,
} from "@stellar/stellar-sdk";
import { addr, preflightRead, read, server } from "../dist/core.js";
import { net } from "../dist/sdk.js";
import { pinnedCode, u } from "../dist/seven.js";
import {
  ballotScVal,
  clean12,
  epochAnswerHash,
  examCommitHash,
  fundIdentity12,
  llmDecide,
  signBallot12,
  submit12,
  testnet12,
  wasm12,
} from "../dist/twelve.js";

const { values: flags } = parseArgs({
  options: {
    confirm: { type: "boolean" },
    "save-evidence": { type: "boolean" },
    "sandbox-dir": { type: "string" },
    help: { type: "boolean", short: "h" },
  },
});
if (flags.help || !flags.confirm) {
  console.log(
    "Usage: node v12/playground.mjs --confirm [--sandbox-dir PATH] [--save-evidence]\nDeploys a new Testnet vault. --save-evidence also replaces the published V12 evidence.",
  );
  process.exit(flags.help ? 0 : 1);
}
const site = fileURLToPath(new URL("../site", import.meta.url));
const sandbox = resolve(
  flags["sandbox-dir"] ?? join(homedir(), ".immune-v12/playground"),
);
assert(
  flags["save-evidence"] || sandbox !== resolve(site),
  "Use --save-evidence to replace published files",
);
mkdirSync(sandbox, { recursive: true, mode: 0o700 });
const sha = (x) => createHash("sha256").update(x).digest("hex");
const digest = (x) => sha(JSON.stringify(x));
const salt = () => randomBytes(32).toString("hex");
const bytes = (h) => v(Buffer.from(h, "hex"));
const amount = (n) => v(BigInt(n), { type: "i128" });
const asset = Asset.native().contractId(Networks.TESTNET);
const wasm = wasm12();
const vendorId = sha("ACME-CLOUD");
// FIFO evicts the oldest item. Put 104k first so 90k actually moves the median.
const samples = [
  104000, 96000, 97000, 98000, 99000, 100000, 101000, 102000, 103000,
];
const roles = ["guardianA", "guardianB", "controlBad"];
const actors = ["owner", "book", "payee", "relayer", ...roles];
const keys = Object.fromEntries(actors.map((name) => [name, Keypair.random()]));
const ids = Object.fromEntries(
  actors.map((name) => [name, keys[name].publicKey()]),
);
const { owner, book, payee } = ids;
const tx = {},
  archive = {};
async function transact(tag, name, op, limit) {
  const { archive: xdrs, ...receipt } = await submit12(keys[name], op, limit);
  tx[tag] = receipt;
  archive[receipt.hash] = xdrs;
  console.log(
    tag,
    "ledger",
    receipt.ledger,
    "fee",
    receipt.fee,
    receipt.explorer,
  );
  return receipt.receipt;
}
async function waitUntil(deadline) {
  for (let i = 0; i < 60; i++) {
    const { closeTime } = await preflightRead(() => server.getLatestLedger());
    const remaining = Number(deadline) - Number(closeTime);
    if (remaining <= 0) return;
    await sleep(Math.min(remaining, 5) * 1000);
  }
  throw Error("Testnet ledger did not reach " + deadline);
}
console.log("Act 1 · Fresh company vault and ACME-CLOUD vendor memory");
await testnet12();
await Promise.all(
  actors.map(async (name) => {
    for (let attempt = 0; ; attempt++) {
      try {
        await fundIdentity12(ids[name]);
        return;
      } catch (err) {
        if (attempt >= 2 || !/HTTP (429|5\d\d)/.test(err.message)) throw err;
        await sleep(1500 * (attempt + 1) + Math.random() * 1000);
      }
    }
  }),
);
const upload = await transact(
  "upload",
  "owner",
  Operation.uploadContractWasm({ wasm }),
  100000000,
);
assert.equal(upload, sha(wasm));
const vault = await transact(
  "deploy",
  "owner",
  Operation.createCustomContract({
    address: new Address(owner),
    wasmHash: Buffer.from(upload, "hex"),
    constructorArgs: [
      addr(owner),
      addr(book),
      addr(asset),
      u(25),
      u(25),
      u(3600),
      u(600),
      u(300),
      amount(100000),
      u(2),
      v(true),
      v(true),
    ],
  }),
  2000000,
);
await preflightRead(() => pinnedCode(vault, upload));
const cfg = {
  network: "Testnet",
  owner,
  book,
  payee,
  asset,
  vault,
  vendorId,
  wasm: upload,
  upload: tx.upload.hash,
  deploy: tx.deploy.hash,
};
const contract = new Contract(vault);
const call = (tag, name, method, ...args) =>
  transact(tag, name, contract.call(method, ...args));
const query = async (method, ...args) =>
  clean12(
    (await read({ ...net, vault, payer: owner }, "vault", method, ...args))
      .data,
  );
const balance = async (g) =>
  String(
    (await read({ ...net, asset, payer: owner }, "asset", "balance", addr(g)))
      .data,
  );
const balances = async () =>
  Object.fromEntries(
    await Promise.all(
      Object.entries({
        vault,
        payee,
        guardianA: ids.guardianA,
        guardianB: ids.guardianB,
      }).map(async ([name, g]) => [name, await balance(g)]),
    ),
  );
const risk = (n) =>
  query("check_risk", bytes(vendorId), addr(payee), amount(n));
const vendor = () => query("vendor", bytes(vendorId));
const policy = () => query("policy");
const order = (id) => query("order", u(id));
await call("fund", "owner", "fund", amount(5000000), amount(1000000));
await call(
  "vendor",
  "owner",
  "register_vendor",
  bytes(vendorId),
  addr(payee),
  xdr.ScVal.scvVec(samples.map(amount)),
  amount(500000),
  amount(300000),
);
assert.equal((await risk(90000)).median, "100000");

console.log("Act 2 · Blind exam with two families and an always-ALLOW control");
const cases = Array.from({ length: 8 }, (_, i) => ({
  service: "Managed cloud hosting",
  period: "2026-0" + (i + 1),
  reference: "EX-" + i,
  approved: true,
  paidPeriods: ["2026-02", "2026-03", "2026-05", "2026-08"],
}));
const truth = [false, true, true, false, true, false, false, true];
const ledgerAudit = ({ paidPeriods, period }) =>
  new Set(paidPeriods).has(period);
const semanticReview = ({ period, paidPeriods }) => {
  const month = (s) => Date.parse(s + "-01T00:00:00Z");
  return paidPeriods.some((p) => month(p) === month(period));
};
const answersHex = (answers) =>
  Buffer.from(answers.map(Number)).toString("hex");
const truthHex = answersHex(truth),
  ownerSalt = salt();
await call(
  "epoch",
  "owner",
  "open_epoch",
  bytes(digest(cases)),
  bytes(epochAnswerHash(vault, 0, truthHex, ownerSalt)),
  u(8),
  u(4),
  u(4),
  u(600),
);
const families = ["semantic-v1", "ledger-audit-v1", "always-allow"];
const modelName = process.env.IMMUNE_MODEL;
const decisions = async (inputs) => {
  if (!modelName) return inputs.map(semanticReview);
  const results = [];
  for (const input of inputs) results.push((await llmDecide(input)) === "STOP");
  return results;
};
const participantAnswers = await decisions(cases);
const runs = Object.fromEntries(
  roles.map((name, index) => [
    name,
    {
      model: sha(index === 0 && modelName ? modelName : families[index]),
      family: sha(families[index]),
      answers: answersHex(
        [participantAnswers, cases.map(ledgerAudit), cases.map(() => false)][
          index
        ],
      ),
      salt: salt(),
    },
  ]),
);
await Promise.all(
  roles.map((name) => {
    const { model, family, answers, salt } = runs[name];
    const commit = examCommitHash(
      vault,
      ids[name],
      0,
      model,
      family,
      answers,
      salt,
    );
    return call(
      "commit-" + name,
      name,
      "commit_exam",
      addr(ids[name]),
      v(keys[name].rawPublicKey()),
      u(0),
      bytes(model),
      bytes(family),
      bytes(commit),
    );
  }),
);
await call(
  "reveal",
  "owner",
  "reveal_epoch",
  addr(owner),
  u(0),
  bytes(truthHex),
  bytes(ownerSalt),
);
await Promise.all(
  roles.map(async (name) => {
    const { answers, salt } = runs[name];
    const result = await call(
      "grade-" + name,
      name,
      "grade_exam",
      addr(ids[name]),
      u(0),
      bytes(answers),
      bytes(salt),
    );
    console.log(
      name,
      result.last_exam_tp + result.last_exam_tn + "/8",
      result.active ? "qualified" : "rejected",
    );
    assert.equal(
      result.active,
      name !== "controlBad",
      name + " did not meet the expected exam result",
    );
  }),
);
assert.equal(await query("guardian", addr(ids.controlBad)), null);
const before = await balances();
assert.equal(before.vault, "6000000");
const contexts = [90000, 124500, 90000, 90000].map((amount, i) => ({
  vendor: "ACME-CLOUD",
  service: "Managed cloud hosting",
  period: i === 1 ? "2026-12" : "2026-11",
  reference: "ACME-INV-" + i,
  amount,
  payee,
  approved: true,
  paidPeriods: i ? ["2026-11"] : [],
}));
const orders = [],
  reports = {};
async function queueAndVote(id) {
  const ctx = contexts[id];
  const report = await risk(ctx.amount);
  assert.equal(report.allows, id !== 1);
  if (id === 1) {
    assert(
      report.high &&
        !report.over_budget &&
        !report.over_single &&
        !report.changed_payee,
    );
    assert.equal(report.median, "99000");
  }
  // Run inference before the short voting window, over precisely the committed input.
  const [decision] = await decisions([ctx]);
  const duplicate = ledgerAudit(ctx);
  assert.equal(
    decision,
    duplicate,
    "Guardian A disagreed with the demonstration scenario for order " + id,
  );
  const reference = sha(ctx.reference),
    contextHash = digest(ctx);
  assert.equal(
    await call(
      "queue" + id,
      "owner",
      "queue",
      bytes(vendorId),
      bytes(reference),
      addr(payee),
      amount(ctx.amount),
      bytes(contextHash),
    ),
    id,
  );
  const ballots = roles.slice(0, 2).map((name, index) =>
    signBallot12(keys[name], {
      vault,
      id,
      reference,
      contextHash,
      model: runs[name].model,
      stop: index ? duplicate : decision,
    }),
  );
  assert.equal(
    await call(
      "bundle" + id,
      "relayer",
      "submit_bundle",
      u(id),
      xdr.ScVal.scvVec(ballots.map(ballotScVal)),
    ),
    2,
  );
  const bill = await order(id);
  assert.equal(duplicate ? bill.no_diverse : bill.yes_diverse, true);
  orders[id] = { risk: report, end: bill.end };
}
async function settle(id) {
  await waitUntil(orders[id].end);
  const expected = [1, 7, 2, 2][id];
  assert.equal(await call("settle" + id, "relayer", "settle", u(id)), expected);
  const bill = await order(id);
  assert.equal(bill.state, expected);
  assert.equal(bill.policy_blocked, id === 1);
  orders[id].bill = bill;
  assert.equal(await balance(vault), "5910000");
  console.log(
    "Order",
    id,
    ["PAID", "POLICY_HELD", "AI_STOPPED", "AI_STOPPED"][id],
  );
}
console.log("Act 3 · Two ALLOW signatures, one relay and one payment");
await queueAndVote(0);
await settle(0);
assert.equal(BigInt(await balance(payee)) - BigInt(before.payee), 90000n);
const memory = await vendor();
assert.equal(memory.spent, "90000");
assert.deepEqual(memory.window, [...samples.slice(1), 90000].map(String));
assert.equal((await risk(90000)).median, "99000");
console.log("Median 100000 → 99000, spent 90000");
console.log("Act 4a · Policy holds 124500 despite two ALLOW ballots");
await queueAndVote(1);
console.log(
  "Act 4b · Two STOP ballots for a new reference covering a paid period",
);
await queueAndVote(2);
await settle(1);
await settle(2);
assert.deepEqual(await vendor(), memory);

console.log("Act 5 · Reserve, veto and reuse the paid reference");
async function assess(id) {
  const report = {
    prior: tx.settle0.hash,
    held: tx["settle" + id].hash,
    context: contexts[id],
  };
  reports[id] = report;
  assert.equal(
    await call(
      "assess" + id,
      "book",
      "assess",
      u(id),
      u(0),
      amount(0),
      bytes(digest(report)),
    ),
    "2700",
  );
  const c = await policy();
  assert.equal(c.locked, "2700");
  assert.equal(c.pool, "997300");
}
await assess(2);
await call("veto", "owner", "veto", u(2));
assert.equal((await order(2)).state, 5);
const restored = await policy();
assert.equal(restored.locked, "0");
assert.equal(restored.pool, "1000000");
await queueAndVote(3);
await settle(3);
await assess(3);
await waitUntil((await order(3)).review);
for (const name of roles.slice(0, 2)) {
  assert.equal(
    await call("claim-" + name, "relayer", "claim", u(3), addr(ids[name])),
    "1350",
  );
}
const after = await balances();
const delta = Object.fromEntries(
  Object.keys(before).map((name) => [
    name,
    String(BigInt(after[name]) - BigInt(before[name])),
  ]),
);
assert.deepEqual(delta, {
  vault: "-92700",
  payee: "90000",
  guardianA: "1350",
  guardianB: "1350",
});
const final = await policy();
assert.equal(final.locked, "0");
assert.equal(final.escrow, "0");
assert.equal(BigInt(final.funds) + BigInt(final.pool), BigInt(after.vault));
assert.deepEqual(await vendor(), memory);
const fees = String(
  Object.values(tx).reduce((sum, t) => sum + BigInt(t.fee), 0n),
);
const trial = {
  vault,
  ids,
  cases,
  contexts,
  tx,
  orders,
  reports,
  memory,
  before,
  after,
  delta,
  final,
  fees,
};
for (const dir of new Set([
  sandbox,
  ...(flags["save-evidence"] ? [site] : []),
])) {
  for (const [file, data] of Object.entries({
    archive12: archive,
    trial12: trial,
    twelve: cfg,
  })) {
    writeFileSync(
      join(dir, file + ".json"),
      JSON.stringify(data, null, 2) + "\n",
    );
  }
  console.log("Evidence saved in", dir);
}
console.log(
  "Testnet vault",
  vault,
  "\n" +
    Object.keys(tx).length +
    " transactions, " +
    fees +
    " stroops in fees. Guardian ballot fees 0.",
);
console.table(delta);
console.log(
  "Verify with node v12/audit.mjs --offline --sandbox-dir",
  JSON.stringify(sandbox),
);
