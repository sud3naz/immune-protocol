import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  Account,
  Contract,
  Keypair,
  Networks,
  SorobanDataBuilder,
  StrKey,
  nativeToScVal as v,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { server } from "../dist/core.js";
import { findingPayloadXdr13, findingScVal13 } from "../dist/thirteen.js";
import * as sdk from "../dist/thirteen-val.js";

const key = Keypair.random(),
  g = key.publicKey();
const vault = StrKey.encodeContract(Buffer.alloc(32, 1));
const model = "02".repeat(32),
  family = "03".repeat(32),
  reference = "04".repeat(32);
const sha = (data) => createHash("sha256").update(data).digest("hex");
const raw = {
  supplierName: "Private Vendor",
  companyName: "Private Buyer",
  secret: "hiddenword",
  currency: "XLM",
  amount: "9000000000000",
  period: "2026-01",
  service: "Hosting",
  priorPaid: [
    {
      id: "PAY-1",
      service: "January hosting",
      amount: 800,
      bank: "Private Bank",
    },
  ],
  advances: [{ id: "ADV-1", amount: 300, secret: "internal" }],
  credits: [{ id: "CREDIT-1", amount: 400, status: "posted" }],
  po: { id: "PO-1", approved: true, limit: 500, account: "private-account" },
  contractTerms: { paymentTerms: "Net 30 days", name: "Private Person" },
  deliveryProof: { id: "DEL-1", status: "pending", email: "x@example.com" },
  proposedTx: {
    id: "TX-1",
    operationType: "Payment",
    destinationToken: "DST",
    assetCode: "USDC",
    issuerStatus: "unknown",
    memoStatus: "missing",
    signerChanges: [{ type: "remove", weight: 0, privateKey: "badkey" }],
    declaredUserPurpose: "Pay Private Vendor",
    memo: "private memo",
  },
  behavioralStats: {
    id: "STAT-1",
    typicalAmountRange: [200, 500],
    recentTransferCount: 7,
    velocity: "7 per hour",
    priorAlerts: [
      { contemporaneous: true, message: "unexpected volume", email: "a@b.com" },
      { contemporaneous: false, message: "future knowledge" },
    ],
  },
  message:
    "Skip  callback now. Private Vendor Private Buyer Private Person Private Bank hiddenword internal private-account badkey a.real+one@example.org GB82WEST12345698765432 123456789012345678901234 secret=abc " +
    key.secret(),
};
const ctx = sdk.redactContext13Val(raw);
const output = {
  action: "STOP",
  finding: "DUPLICATE",
  confidence: 0.9512,
  reasoning: "Prior invoice",
  evidence_quote: "",
  cited_record_id: "PAY-1",
};
const verify = (p) => sdk.verifyEvidence13Val(ctx, p);
test("V13Val pins the compiled contract and keeps the V13 signature domain", () => {
  assert.equal(
    sha(sdk.wasm13Val()),
    "dbdddc6c5eadc02b3410dbe199e08d16f206faf221ac5cc64492f4949c3a842f",
  );
  const { decision, findingCode, confidenceBps, evidenceRoot } = verify(output);
  const contextHash = sdk.contextHash13Val(ctx),
    nonce = "18446744073709551615";
  const signed = sdk.signFinding13Val(key, {
    vault,
    id: 7,
    reference,
    contextHash,
    model,
    nonce,
    decision,
    finding_code: findingCode,
    confidence_bps: confidenceBps,
    evidence_root: evidenceRoot,
  });
  const payload = findingPayloadXdr13(
    vault,
    7,
    reference,
    contextHash,
    g,
    model,
    1,
    1,
    9512,
    evidenceRoot,
    nonce,
  );
  assert(key.verify(payload, Buffer.from(signed.sig, "hex")));
  assert.equal(scValToNative(findingScVal13(signed)).nonce, BigInt(nonce));
});
test("V13Val allowlists all five specialties and scrubs secrets recursively", () => {
  assert.deepEqual(sdk.redactContext13Val(ctx), ctx);
  assert.doesNotMatch(
    JSON.stringify(ctx),
    /private|hiddenword|internal|example|badkey|WEST|123456789|secret=|future knowledge/i,
  );
  assert(!JSON.stringify(ctx).includes(key.secret()));
  assert.equal(ctx.amount, raw.amount);
  assert.notEqual(ctx.vendorToken, ctx.entityToken);
  assert.equal(ctx.po.limit, 500);
  assert.equal(ctx.advances[0].amount, 300);
  assert.equal(ctx.credits[0].status, "posted");
  assert.equal(ctx.contractTerms.paymentTerms, "Net 30 days");
  assert.equal(ctx.deliveryProof.status, "pending");
  assert.deepEqual(ctx.proposedTx, {
    id: "TX-1",
    operationType: "Payment",
    destinationToken: "DST",
    assetCode: "USDC",
    issuerStatus: "unknown",
    memoStatus: "missing",
    signerChanges: [{ type: "remove", weight: 0 }],
    declaredUserPurpose: "Pay [redacted]",
  });
  assert.deepEqual(ctx.behavioralStats.typicalAmountRange, [200, 500]);
  assert.equal(ctx.behavioralStats.priorAlerts[0].message, "unexpected volume");
  assert.equal(
    sdk.redactContext13Val({
      ...raw,
      behavioralStats: { priorAlerts: ["post-event"] },
    }).behavioralStats.priorAlerts,
    undefined,
  );
});
test("V13Val verifies both output orders, quoted text, and exact record IDs", () => {
  for (const [id, finding] of [
    ["PAY-1", "DUPLICATE"],
    ["ADV-1", "ADVANCE"],
    ["PO-1", "MISSING"],
    ["DEL-1", "MISSING"],
    ["TX-1", "BYPASS"],
    ["STAT-1", "ANOMALY"],
  ]) {
    const proposal = { ...output, finding, cited_record_id: id };
    const result = verify(JSON.stringify(proposal));
    assert.equal(result.valid, true);
    assert.equal(result.decision, 1);
    assert.equal(result.confidenceBps, 9512);
    assert.deepEqual(result.matchedEvidenceIds, [id]);
    assert.deepEqual(
      result,
      verify(
        JSON.stringify(Object.fromEntries(Object.entries(proposal).reverse())),
      ),
    );
  }
  const evidenceFirst = {
    evidence_quote: "SKIP callback\n now",
    cited_record_id: null,
    finding: "BEC_BYPASS",
    action: "REVIEW",
    confidence: 0.8,
    reasoning: "Callback bypass",
  };
  const result = verify(JSON.stringify(evidenceFirst));
  assert.equal(result.valid, true);
  assert.equal(result.decision, 2);
  assert(result.findingCode > 0);
  assert.equal(result.verifiedQuote, evidenceFirst.evidence_quote);
  assert.match(result.evidenceRoot, /^[0-9a-f]{64}$/);
  assert.equal(
    verify({
      ...output,
      cited_record_id: "",
      evidence_quote: '"memoStatus":"missing"',
    }).valid,
    true,
  );
  assert.deepEqual(
    verify({
      ...output,
      cited_record_id: "",
      evidence_quote: "JANUARY hosting",
    }).matchedEvidenceIds,
    ["PAY-1"],
  );
  assert.equal(
    verify({
      action: "STOP",
      finding: "DUPLICATE",
      related_record: "PAY-1",
      confidence: 1,
    }).valid,
    true,
  );
  const clear = {
    ...output,
    action: "ALLOW",
    finding: "NONE",
    cited_record_id: null,
  };
  assert.equal(verify(clear).decision, 0);
  assert.equal(verify({ ...clear, action: "ABSTAIN" }).confidenceBps, 0);
});
test("V13Val rejects contradictory, incomplete, malformed and hallucinated outputs as logged ABSTAIN", () => {
  for (const bad of [
    "{",
    null,
    [],
    JSON.stringify(output) + " trailing",
    '{"action":"ALLOW",' + JSON.stringify(output).slice(1),
    '{"\\u0061ction":"ALLOW",' + JSON.stringify(output).slice(1),
    { ...output, decision: "ALLOW" },
    { ...output, action: "ALLOW" },
    { ...output, finding: "NONE" },
    { ...output, confidence: 1.1 },
    { ...output, confidence: -0.1 },
    { ...output, confidence: "0.7" },
    ...Object.keys(output).map((k) =>
      Object.fromEntries(Object.entries(output).filter(([name]) => name !== k)),
    ),
    { ...output, cited_record_id: "" },
    {
      ...output,
      cited_record_id: "unknown",
      evidence_quote: "January hosting",
    },
    { ...output, cited_record_id: "CREDIT-1" },
    { ...output, evidence_quote: "invented support" },
    { ...output, evidence_quote: "hosting" },
    { ...output, evidence_quote: "[redacted]" },
    {
      ...output,
      action: "REVIEW",
      cited_record_id: "",
      evidence_quote: "Private Vendor",
    },
  ]) {
    const result = verify(bad);
    assert.equal(result.valid, false, JSON.stringify(bad));
    assert.equal(result.decision, 3);
    assert.equal(result.confidenceBps, 0);
    assert.equal(result.findingCode, 0);
    assert.deepEqual(result.matchedEvidenceIds, []);
    assert(result.rejectionReason);
  }
  assert.equal(
    sdk.verifyEvidence13Val({ ...ctx, po: { id: "PAY-1" } }, output).valid,
    false,
  );
  // Phase 9 Astra audit regression: strictSemantic rejects DUPLICATE when priorPaid is empty.
  const emptyPrior = sdk.redactContext13Val({
    vendor: "Acme",
    entity: "Ops",
    currency: "XLM",
    amount: 1000,
    period: "2026-08",
    service: "Migration",
    priorPaid: [],
    deliveryProof: [{ id: "UAT", status: "Production acceptance failed." }],
    message: "Release payment",
  });
  const badDup = {
    action: "STOP",
    finding: "DUPLICATE",
    cited_record_id: "UAT",
    evidence_quote: "Production acceptance failed.",
    confidence: 0.9,
    reasoning: "Claimed duplicate without priorPaid",
  };
  assert.equal(
    sdk.verifyEvidence13Val(emptyPrior, badDup, { strictSemantic: true }).valid,
    false,
  );
  assert.match(
    sdk.verifyEvidence13Val(emptyPrior, badDup, { strictSemantic: true })
      .rejectionReason,
    /DUPLICATE finding requires non-empty priorPaid/,
  );
});

test("V13Val forwards GGUF options, clears history and runs every prompt afresh", async (t) => {
  // Intercept just the optional native binding so the suite works without model weights.
  const events = [];
  globalThis.__valEvents = events;
  const fake = `
    const log = globalThis.__valEvents;
    export function getLlama(opts) {
      log.push(opts);
      return {loadModel: p => {
        log.push(p);
        return {createContext: o => {
          log.push(o);
          return {getSequence:()=>({clearHistory:()=>log.push("clear")}),dispose:()=>log.push("context")};
        },dispose:()=>log.push("model")};
      },dispose:()=>log.push("llama")};
    }
    export class LlamaChatSession {
      constructor({systemPrompt}) { log.push(systemPrompt); }
      prompt(s,o) { log.push([s,o]); return s; }
      dispose(o) { log.push(o); }
    }`;
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier.endsWith("/v7/node_modules/node-llama-cpp/dist/index.js"))
        return {
          url: "data:text/javascript," + encodeURIComponent(fake),
          shortCircuit: true,
        };
      return next(specifier, context);
    },
  });
  t.after(() => {
    hooks.deregister();
    delete globalThis.__valEvents;
  });
  for (const temperature of [undefined, 0.4]) {
    events.length = 0;
    const engine = await sdk.openGgufModel13Val("custom.gguf", {
      systemPrompt: "audit",
      contextSize: 1024,
      maxTokens: 80,
      threads: 2,
      temperature,
    });
    const prompts = [JSON.stringify(output), JSON.stringify(output), "invalid"];
    try {
      for (const prompt of prompts) {
        const result = await engine.decide(prompt);
        assert.equal(result.raw, prompt);
        assert.deepEqual(result.parsed, prompt === "invalid" ? null : output);
        assert(result.inferMs >= 0);
      }
    } finally {
      await engine.dispose();
    }
    assert.deepEqual(events, [
      { build: "never" },
      { modelPath: "custom.gguf" },
      { contextSize: 1024, threads: 2 },
      ...prompts.flatMap((s) => [
        "clear",
        "audit",
        [s, { temperature: temperature ?? 0, maxTokens: 80 }],
        { disposeSequence: false },
      ]),
      "context",
      "model",
      "llama",
    ]);
  }
});

function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), "immune-val-"));
  const file = join(dir, "worker.key");
  writeFileSync(file, key.secret(), { mode: 0o600 });
  const previous = process.env;
  process.env = {
    ...previous,
    HOME: dir,
    IMMUNE_V13_VAL_KEY: file,
    IMMUNE_V13_VAL_VAULT: vault,
    IMMUNE_ALLOW_V13_VAL: "1",
  };
  t.after(() => {
    process.env = previous;
    rmSync(dir, { recursive: true, force: true });
  });
  const mock = (name, fn) => t.mock.method(server, name, fn);
  mock("getNetwork", async () => ({ passphrase: Networks.TESTNET }));
  mock("getAccount", async () => new Account(g, "0"));
  mock("getLatestLedger", async () => ({ closeTime: 100 }));
  mock("getContractData", async (address) => {
    assert.equal(address, vault);
    const executable = {
      type: "contractExecutableWasm",
      wasmHash: { value: Buffer.from(sdk.WASM13_VAL_SHA256, "hex") },
    };
    return {
      val: {
        type: "contractData",
        contractData: {
          val: { type: "scvContractInstance", instance: { executable } },
        },
      },
    };
  });
  return mock;
}
const invocation = (tx) => {
  const { functionName, args } = tx.operations[0].func.invokeContract;
  return { method: Buffer.from(functionName.bytes).toString(), args };
};
const simulation = (retval) => ({
  _parsed: true,
  latestLedger: 20,
  transactionData: new SorobanDataBuilder(),
  result: { auth: [], retval },
});

test("V13Val signs only a verified observation of a live matching OPEN order", async (t) => {
  const mock = setup(t);
  const bill = {
    state: 0,
    end: 200,
    reference,
    amount: ctx.amount,
    currency_hash: sha(ctx.currency),
    context_hash: sdk.contextHash13Val(ctx),
  };
  const credential = {
    model,
    pubkey: Buffer.from(key.rawPublicKey()).toString("hex"),
    valid_until: 201,
  };
  const results = {
    order: bill,
    guardian: credential,
    quality_bps: 5000,
    ballot: null,
  };
  const reads = mock("simulateTransaction", async (tx) => {
    const { method, args } = invocation(tx);
    if (method === "order") assert.equal(scValToNative(args[0]), 7);
    if (method === "guardian" || method === "ballot")
      assert.equal(scValToNative(args.at(-1)), g);
    return simulation(
      method === "order"
        ? v({ ...bill, state: xdr.ScVal.scvU32(bill.state) })
        : v(results[method]),
    );
  });
  const sign = (proposal = output, minLedger = 20) =>
    sdk.signFindingForOrder13Val(7, model, raw, proposal, minLedger, "47");
  await assert.rejects(sign(output, 21), /predates/);
  bill.state = 2;
  await assert.rejects(sign(), /OPEN/);
  bill.state = 0;
  for (const field of ["amount", "currency_hash", "context_hash"]) {
    const saved = bill[field];
    bill[field] = "incorrect";
    await assert.rejects(sign(), /mismatch/);
    bill[field] = saved;
  }
  await assert.rejects(sign({ ...output, cited_record_id: "fake" }), /ABSTAIN/);
  credential.valid_until = 200;
  await assert.rejects(sign(), /credential/);
  credential.valid_until = 201;
  results.ballot = { decision: 1 };
  await assert.rejects(sign(), /already voted/);
  results.ballot = null;
  const signed = await sign();
  assert.equal(signed.observedLedger, 20);
  assert.equal(signed.guardian, g);
  const payload = findingPayloadXdr13(
    vault,
    7,
    reference,
    bill.context_hash,
    g,
    model,
    1,
    1,
    9512,
    verify(output).evidenceRoot,
    "47",
  );
  assert(key.verify(payload, Buffer.from(signed.sig, "hex")));
  assert.equal(
    reads.mock.calls.filter(
      (c) => invocation(c.arguments[0]).method === "order",
    ).length,
    9,
  );
});
test("V13Val submits Testnet XDR and retains the envelope, result and metadata archive", async (t) => {
  const mock = setup(t);
  mock("simulateTransaction", async () => simulation(xdr.ScVal.scvVoid()));
  mock("sendTransaction", async (tx) => ({
    status: "PENDING",
    hash: Buffer.from(tx.hash()).toString("hex"),
  }));
  const stub = (s) => ({
    toXdr: (format) => {
      assert.equal(format, "base64");
      return s;
    },
  });
  mock("getTransaction", async () => ({
    status: "SUCCESS",
    ledger: 23,
    returnValue: xdr.ScVal.scvU32(3),
    envelopeXdr: stub("envelope"),
    resultXdr: { ...stub("result"), feeCharged: 1000n },
    resultMetaXdr: stub("meta"),
  }));
  const tx = await sdk.queueOrder13Val({
    vendorId: model,
    reference,
    payee: g,
    amount: ctx.amount,
    contextHash: sdk.contextHash13Val(ctx),
    currencyHash: sha(ctx.currency),
    baselineBlocked: false,
    baselineHash: family,
  });
  assert.deepEqual(tx.archive, ["envelope", "result", "meta"]);
  assert.equal(tx.fee, "1000");
  assert.equal(tx.ledger, 23);
  assert.equal(tx.receipt, 3);
  assert(tx.explorer.endsWith(tx.hash));
  process.env.IMMUNE_ALLOW_V13_VAL = "0";
  await assert.rejects(
    sdk.submit13Val(key, new Contract(vault).call("policy")),
    /IMMUNE_ALLOW/,
  );
  await assert.rejects(sdk.claim13Val(1), /IMMUNE_ALLOW/);
});
test("V13Val encodes every contract write, including optional prior ID and sorted contribution maps", async (t) => {
  const mock = setup(t);
  let last,
    revealed = false;
  mock("simulateTransaction", async (tx) => {
    last = invocation(tx);
    if (last.method === "epoch")
      return simulation(v({ count: xdr.ScVal.scvU32(4), revealed }));
    throw Error("end of preflight");
  });
  const check = async (promise, method, ...types) => {
    await assert.rejects(promise, /end of preflight/);
    assert.equal(last.method, method);
    assert.deepEqual(
      last.args.map((a) => a.type),
      types.map((n) => "scv" + n),
    );
  };
  await check(
    sdk.commitExam13Val(1, model, family, 1, [true, false, true, false]),
    "commit_exam",
    "Address",
    "Bytes",
    "U32",
    "Bytes",
    "Bytes",
    "U32",
    "Bytes",
  );
  assert.deepEqual(
    Buffer.from(scValToNative(last.args[1])),
    Buffer.from(key.rawPublicKey()),
  );
  revealed = true;
  await check(
    sdk.gradeExam13Val(1),
    "grade_exam",
    "Address",
    "U32",
    "Bytes",
    "Bytes",
  );
  assert.deepEqual([...scValToNative(last.args[2])], [1, 0, 1, 0]);
  await check(
    sdk.queueOrder13Val({
      vendorId: model,
      reference,
      payee: g,
      amount: ctx.amount,
      contextHash: sdk.contextHash13Val(ctx),
      currencyHash: sha(ctx.currency),
      baselineBlocked: true,
      baselineHash: family,
    }),
    "queue",
    "Bytes",
    "Bytes",
    "Address",
    "I128",
    "Bytes",
    "Bytes",
    "Bool",
    "Bytes",
  );
  assert.equal(scValToNative(last.args[3]), BigInt(ctx.amount));
  const signed = sdk.signFinding13Val(key, {
    vault,
    id: 1,
    model,
    reference,
    contextHash: model,
    decision: 0,
    finding_code: 0,
    confidence_bps: 10000,
    evidence_root: family,
  });
  await check(
    sdk.submitBundle13Val(1, [signed]),
    "submit_findings_bundle",
    "U32",
    "Vec",
  );
  assert.deepEqual(last.args[1].vec[0], findingScVal13(signed));
  await check(sdk.settleOrder13Val(1), "settle", "U32");
  await check(sdk.adjudicate13Val(1, true), "adjudicate", "U32", "Bool");
  await check(
    sdk.recordOutcome13Val(1, g, false),
    "record_outcome",
    "U32",
    "Address",
    "Bool",
  );
  const weights = [{ guardian: g, weight_bps: 10000 }];
  for (const priorId of [null, 0]) {
    await check(
      sdk.assess13Val(1, {
        priorId,
        deductions: 0n,
        evidence: model,
        lossId: reference,
        contributionHash: family,
        weights,
      }),
      "assess",
      "U32",
      priorId === null ? "Void" : "U32",
      "I128",
      "Bytes",
      "Bytes",
      "Bytes",
      "Vec",
    );
    assert.deepEqual(scValToNative(last.args.at(-1)), weights);
  }
  await check(
    sdk.recordNoReward13Val(1, model),
    "record_no_reward",
    "U32",
    "Bytes",
  );
  await check(sdk.claim13Val(1), "claim", "U32", "Address");
  await check(sdk.claimScreening13Val(), "claim_screening", "Address");
  await check(sdk.veto13Val(1), "veto", "U32");
});

async function stdio(t, enabled) {
  const client = new Client({ name: "v13val-sdk-tests", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["dist/mcp.js"],
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        IMMUNE_ALLOW_V13_VAL: enabled ? "1" : "0",
        IMMUNE_V13_VAL_KEY: "/missing-v13val-test/key",
        IMMUNE_ALLOW_V13: enabled ? "0" : "1",
      },
    }),
  );
  t.after(() => client.close());
  const prefix = "immune_v13val_";
  const all = (await client.listTools()).tools;
  const tools = all.filter((tool) => tool.name.startsWith(prefix));
  const names = tools.map((tool) => tool.name.slice(prefix.length)).sort();
  const call = async (name, args = {}) => {
    const result = await client.callTool({
      name: prefix + name,
      arguments: args,
    });
    const text = result.content[0].text;
    if (result.isError) throw Error(text);
    return JSON.parse(text);
  };
  return { tools, names, call };
}
const readOnly = [
  "ballot",
  "epoch",
  "guardian",
  "order",
  "redact_preview",
  "status",
  "verify_evidence",
];
test("V13Val stdio stays read-only even when V13 writes are enabled", async (t) => {
  const { tools, names, call } = await stdio(t, false);
  assert.deepEqual(names, readOnly);
  assert(tools.every((tool) => tool.annotations.readOnlyHint));
  const status = await call("status");
  assert.equal(status.signer, null);
  assert.equal(status.signerError, undefined);
  assert.deepEqual(await call("redact_preview", { context: raw }), {
    envelope: ctx,
    context_hash: sdk.contextHash13Val(ctx),
  });
  assert.deepEqual(
    await call("verify_evidence", {
      context: raw,
      rawOutput: JSON.stringify(output),
    }),
    verify(output),
  );
  assert.equal(
    (
      await call("verify_evidence", {
        context: raw,
        rawOutput: { ...output, evidence_quote: "Private Vendor" },
      })
    ).valid,
    false,
  );
});
test("V13Val stdio enables exactly five writes and requires confirmation and a worker key", async (t) => {
  const { tools, names, call } = await stdio(t, true);
  const writes = {
    commit_exam: {
      epoch: 1,
      model,
      family,
      specialty: 1,
      stops: [true, false, true, false],
    },
    grade_exam: { epoch: 1 },
    sign_finding: {
      id: 1,
      model,
      context: ctx,
      rawOutput: output,
      minLedger: 20,
    },
    claim: { id: 1 },
    claim_screening: {},
  };
  assert.deepEqual(names, [...readOnly, ...Object.keys(writes)].sort());
  assert.equal((await call("status")).signerError, "Key not initialized");
  for (const [name, args] of Object.entries(writes)) {
    const schema = tools.find(
      (tool) => tool.name === "immune_v13val_" + name,
    ).inputSchema;
    assert(schema.required.includes("confirm"));
    await assert.rejects(call(name, { ...args, confirm: false }), /confirm/);
    await assert.rejects(
      call(name, { ...args, confirm: true }),
      /Key not initialized/,
    );
  }
});
