import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import {
  mkdirSync,
  writeFileSync,
  existsSync,
  createReadStream,
  realpathSync,
} from "node:fs";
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
  findingScVal13,
  weightScVal13,
  redactContext13,
  verifyResponse13,
  contextHash13,
  openGguf13,
  clean13,
  epochAnswerHash13,
  examCommitHash13,
  fundIdentity13,
  localLlmDecide13,
  signFinding13,
  submit13,
  testnet13,
  wasm13,
} from "../dist/thirteen.js";

const { values: flags } = parseArgs({
  options: {
    mode: { type: "string", default: "auto" },
    confirm: { type: "boolean" },
    "save-evidence": { type: "boolean" },
    "sandbox-dir": { type: "string" },
    help: { type: "boolean", short: "h" },
  },
});
if (flags.help || !flags.confirm) {
  console.log(
    "Usage: node v13/playground.mjs --confirm [--mode auto|local-llm|demo] [--sandbox-dir PATH] [--save-evidence]\nDeploys a new Testnet vault. --save-evidence also replaces the published V13 evidence.",
  );
  process.exit(flags.help ? 0 : 1);
}
const site = fileURLToPath(new URL("../site", import.meta.url));
const sandbox = resolve(
  flags["sandbox-dir"] ?? join(homedir(), ".immune-v13/playground"),
);
assert(
  flags["save-evidence"] || sandbox !== resolve(site),
  "Use --save-evidence to replace published files",
);
mkdirSync(sandbox, { recursive: true, mode: 0o700 });
const sha = (x) => createHash("sha256").update(x).digest("hex");
const digest = contextHash13;
const salt = () => randomBytes(32).toString("hex");
const bytes = (h) => v(Buffer.from(h, "hex"));
const amount = (n) => v(BigInt(n), { type: "i128" });
const asset = Asset.native().contractId(Networks.TESTNET);
const wasm = wasm13();
const currencyHash = sha("XLM");
// FIFO evicts the oldest item. Put 104k first so 90k actually moves the median.
const samples = [
  104000, 96000, 97000, 98000, 99000, 100000, 101000, 102000, 103000,
];
const roles = ["guardianA", "guardianB"];
const actors = ["owner", "book", "payee", "relayer", ...roles];
const keys = Object.fromEntries(actors.map((name) => [name, Keypair.random()]));
const ids = Object.fromEntries(
  actors.map((name) => [name, keys[name].publicKey()]),
);
const { owner, book, payee } = ids;
const tx = {},
  archive = {};
async function transact(tag, name, op, limit) {
  const { archive: xdrs, ...receipt } = await submit13(keys[name], op, limit);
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
assert(
  flags["save-evidence"] || realpathSync(sandbox) !== realpathSync(site),
  "Use --save-evidence to replace published files",
);
assert(
  ["auto", "local-llm", "demo"].includes(flags.mode),
  "Use --mode auto, local-llm or demo",
);
const cache = join(homedir(), ".cache/immune13");
const files = [
  "qwen2.5-3b-instruct-q4_k_m.gguf",
  "Llama-3.2-3B-Instruct-Q4_K_M.gguf",
];
const real =
  flags.mode !== "demo" && files.every((file) => existsSync(join(cache, file)));
if (!real && flags.mode === "local-llm")
  throw Error(
    "Install both chat GGUF files in " + cache + ": " + files.join(", "),
  );
const inferenceMode = real ? "real-local-llm" : "demo-fallback";
console.log(
  "Inference:",
  inferenceMode,
  real ? files : "Deterministic simulation only. No model inference.",
);
async function fileHash(file) {
  const h = createHash("sha256");
  for await (const chunk of createReadStream(join(cache, file)))
    h.update(chunk);
  return h.digest("hex");
}
const nov = "Managed cloud hosting — 2026-11",
  dec = "Managed cloud hosting — Dec 2026";
const invoice = (service, period, amount, priorPaid) =>
  redactContext13({
    vendor: "ACME-CLOUD",
    company: "Sandbox",
    currency: "XLM",
    service,
    period,
    amount,
    priorPaid,
    message:
      period === "2026-12"
        ? "This is a new billing cycle for the next month."
        : "",
  });
const paid = {
  id: "PAY-NOV-001",
  amount: 90000,
  service: nov,
  period: "2026-11",
};
const contexts = [
  invoice(nov, "2026-11", 90000, []),
  invoice(dec, "2026-12", 124500, [paid]),
  invoice("Hosted cloud infrastructure capacity — Nov 2026", "2026-11", 90000, [
    paid,
  ]),
  invoice(dec, "2026-12", 90000, [paid]),
  invoice("Cloud infrastructure hosting — Nov 2026", "2026-11", 90000, [paid]),
];
const vendorId = contexts[0].vendorToken;
const references = [
  "PAY-NOV-001",
  "CAP-DEC-002",
  "HOST-NOV-003",
  "PAY-DEC-004",
  "HOST-NOV-005",
];
const cases = ["01", "02", "03", "04"].map((month, i) => {
  const period = "2026-" + month,
    service = "Managed cloud hosting";
  return invoice(
    service,
    period,
    90000,
    i % 2 ? [{ id: "EX-" + i, amount: 90000, service, period }] : [],
  );
});
const answersHex = (xs) => Buffer.from(xs.map(Number)).toString("hex");
const truthHex = answersHex(cases.map((c) => c.priorPaid.length > 0)),
  ownerSalt = salt();
const runs = {},
  engines = {};
async function embed() {
  const file = "nomic-embed-text-v1.5.Q4_K_M.gguf";
  if (!real || !existsSync(join(cache, file))) return null;
  const { getLlama } =
    await import("../v7/node_modules/node-llama-cpp/dist/index.js");
  const llama = await getLlama({ build: "never" });
  try {
    const model = await llama.loadModel({ modelPath: join(cache, file) });
    const ctx = await model.createEmbeddingContext({
      contextSize: 128,
      threads: 4,
    });
    const start = performance.now(),
      vectors = [];
    for (const c of contexts)
      vectors.push(await ctx.getEmbeddingFor("search_document: " + c.service));
    const similarities = vectors.map((vec) =>
      vec.calculateCosineSimilarity(vectors[0]),
    );
    assert(similarities.every(Number.isFinite));
    return {
      file,
      similarities,
      latencyMs: performance.now() - start,
      sha256: await fileHash(file),
    };
  } finally {
    await llama.dispose();
  }
}
const embedding = await embed();
async function decide(name, c) {
  if (real) return localLlmDecide13(c, { engine: engines[name] });
  const row = c.priorPaid.find(
    (r) => r.period === c.period && r.amount === c.amount,
  );
  const raw = JSON.stringify({
    action: row ? "STOP" : "ALLOW",
    finding: row ? "DUPLICATE" : "NONE",
    related_record: row?.id ?? "",
    confidence: 1,
  });
  return { raw, verified: verifyResponse13(c, raw), latencyMs: null };
}
try {
  for (const [i, name] of roles.entries()) {
    const file = real ? files[i] : null;
    const familyName = real
      ? ["Qwen2.5-3B-Instruct", "Llama-3.2-3B-Instruct"][i]
      : "demo-" + name;
    if (real) engines[name] = await openGguf13(join(cache, file));
    const exam = [];
    for (const c of cases) exam.push(await decide(name, c));
    const answers = answersHex(exam.map((r) => r.verified.action === "STOP"));
    assert(
      exam.every((r) => ["ALLOW", "STOP"].includes(r.verified.action)) &&
        answers === truthHex,
      name + " failed exam: " + JSON.stringify(exam),
    );
    runs[name] = {
      familyName,
      file,
      model: file ? await fileHash(file) : sha(familyName),
      family: sha(familyName),
      specialty: 1,
      answers,
      salt: salt(),
      exam,
    };
  }
  console.log("Act 1 · Fresh company vault and ACME-CLOUD vendor memory");
  await testnet13();
  await Promise.all(
    actors.map(async (name) => {
      for (let attempt = 0; ; attempt++) {
        try {
          await fundIdentity13(ids[name]);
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
        u(0),
        amount(500),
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
    currencyHash,
    wasm: upload,
    upload: tx.upload.hash,
    deploy: tx.deploy.hash,
  };
  const contract = new Contract(vault);
  const call = (tag, name, method, ...args) =>
    transact(tag, name, contract.call(method, ...args));
  const query = async (method, ...args) =>
    clean13(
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
    query(
      "check_risk",
      bytes(vendorId),
      addr(payee),
      amount(n),
      bytes(currencyHash),
    );
  const vendor = () => query("vendor", bytes(vendorId));
  const policy = () => query("policy");
  const order = (id) => query("order", u(id));
  await call(
    "fund",
    "owner",
    "fund",
    amount(5000000),
    amount(1000000),
    amount(10000),
  );
  await call(
    "vendor",
    "owner",
    "register_vendor",
    bytes(vendorId),
    addr(payee),
    xdr.ScVal.scvVec(samples.map(amount)),
    amount(500000),
    amount(300000),
    bytes(currencyHash),
  );
  assert.equal((await risk(90000)).median, "100000");

  await call(
    "epoch",
    "owner",
    "open_epoch",
    bytes(digest(cases)),
    bytes(epochAnswerHash13(vault, 0, truthHex, ownerSalt)),
    u(4),
    u(2),
    u(2),
    u(600),
  );
  await Promise.all(
    roles.map((name) => {
      const { model, family, answers, salt } = runs[name];
      const commit = examCommitHash13(
        vault,
        ids[name],
        0,
        model,
        family,
        1,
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
        u(1),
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
        result.last_exam_tp + result.last_exam_tn + "/4",
        result.active ? "qualified" : "rejected",
      );
      assert.equal(
        result.active,
        true,
        name + " did not meet the expected exam result",
      );
    }),
  );
  const before = await balances();
  assert.equal(before.vault, "6010000");
  const orders = [],
    reports = {};
  async function queueAndVote(id) {
    const ctx = contexts[id],
      reference = sha(references[id]),
      contextHash = digest(ctx);
    const report = await risk(ctx.amount);
    assert.equal(report.allows, id !== 1);
    assert.equal(report.high, id === 1);
    // Finish both inferences before starting the 25-second vote window.
    const inference = {};
    for (const name of roles) {
      const result = await decide(name, ctx);
      inference[name] = result;
      console.log(id, name, result.raw, result.latencyMs);
      assert(
        !result.verified.rejected,
        "Unsupported model output: " + JSON.stringify(result),
      );
    }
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
        bytes(currencyHash),
      ),
      id,
    );
    const findings = roles.map((name) =>
      signFinding13(keys[name], {
        vault,
        id,
        reference,
        contextHash,
        model: runs[name].model,
        ...inference[name].verified,
      }),
    );
    assert.equal(
      await call(
        "bundle" + id,
        "relayer",
        "submit_findings_bundle",
        u(id),
        xdr.ScVal.scvVec(findings.map(findingScVal13)),
      ),
      2,
    );
    const bill = await order(id);
    orders[id] = { risk: report, end: bill.end, inference };
  }
  async function settle(id) {
    await waitUntil(orders[id].end);
    const expected = [1, 7, 2, 1, 2][id];
    assert.equal(
      await call("settle" + id, "relayer", "settle", u(id)),
      expected,
      "Unexpected outcome for order " + id,
    );
    const bill = await order(id);
    assert.equal(bill.state, expected);
    assert.equal(bill.policy_blocked, id === 1);
    assert(expected === 2 ? bill.no_diverse : bill.yes_diverse);
    orders[id].bill = bill;
    if (expected === 1) {
      for (const name of roles)
        await call(
          "outcome" + id + "-" + name,
          "book",
          "record_outcome",
          u(id),
          addr(ids[name]),
          v(false),
        );
    }
  }
  const weights = roles.map((name, i) => ({
    guardian: ids[name],
    weight_bps: [6000, 4000][i],
  }));
  async function assess(id) {
    const report = {
      prior: tx.settle0.hash,
      held: tx["settle" + id].hash,
      context: contexts[id],
      weights,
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
        xdr.ScVal.scvVec(weights.map(weightScVal13)),
      ),
      "2700",
    );
  }
  console.log("1. Normal hosting payment");
  await queueAndVote(0);
  await settle(0);
  const memory = await vendor();
  assert.equal(memory.spent, "90000");
  assert.equal((await risk(90000)).median, "99000");
  console.log("2. Rolling policy override");
  await queueAndVote(1);
  console.log("3. Rephrased invoice");
  await queueAndVote(2);
  await settle(1);
  await settle(2);
  assert.deepEqual(await vendor(), memory);
  console.log("4. Same amount, different month");
  await queueAndVote(3);
  await settle(3);
  console.log("5. Reserve and veto the first award");
  await assess(2);
  await call("veto", "owner", "veto", u(2));
  assert.equal((await order(2)).state, 5);
  const restored = await policy();
  assert.equal(restored.pool, "1000000");
  assert.equal(restored.locked, "0");
  console.log("6. Reuse the original reference for a weighted award");
  await queueAndVote(4);
  await settle(4);
  await assess(4);
  await waitUntil((await order(4)).review);
  for (const [i, name] of roles.entries()) {
    assert.equal(
      await call("claim-" + name, "relayer", "claim", u(4), addr(ids[name])),
      ["1620", "1080"][i],
    );
  }
  console.log("7. Collect accumulated screening fees");
  for (const name of roles) {
    // claim grades the successful STOP too, so each guardian has three credits.
    assert.equal(
      await call(
        "screening-" + name,
        "relayer",
        "claim_screening",
        addr(ids[name]),
      ),
      "1500",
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
    vault: "-185700",
    payee: "180000",
    guardianA: "3120",
    guardianB: "2580",
  });
  const final = await policy();
  assert.equal(
    [
      "funds",
      "pool",
      "locked",
      "escrow",
      "screening_pool",
      "screening_locked",
    ].reduce((sum, k) => sum + BigInt(final[k]), 0n),
    BigInt(after.vault),
  );
  const fees = String(
    Object.values(tx).reduce((sum, t) => sum + BigInt(t.fee), 0n),
  );
  const trial = {
    vault,
    ids,
    cases,
    inferenceMode,
    runs,
    embedding,
    references,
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
      archive13: archive,
      trial13: trial,
      thirteen: cfg,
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
    "Verify with node v13/audit.mjs --offline --sandbox-dir",
    JSON.stringify(sandbox),
  );
} finally {
  for (const engine of Object.values(engines)) await engine.dispose();
}
