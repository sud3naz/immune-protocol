import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { once } from "node:events";
import { createServer } from "node:http";
import { Keypair, StrKey, xdr, scValToNative } from "@stellar/stellar-sdk";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import {
  redactContext13,
  contextHash13,
  verifyFinding13,
  epochAnswerHash13,
  examCommitHash13,
  signFinding13,
  findingScVal13,
  findingPayloadXdr13,
  weightScVal13,
  localLlmDecide13,
} from "../dist/thirteen.js";
const vault = StrKey.encodeContract(Buffer.alloc(32, 1));
const key = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 42));
const model = "02".repeat(32),
  family = "03".repeat(32),
  salt = "04".repeat(32);
const reference = "05".repeat(32),
  nonce = "18446744073709551615";
const missing = "/missing-immune-v13-test/participant.key";
const raw = {
  companyName: "Financial Company",
  supplierName: "Real Supplier",
  bankDetails: { iban: "GB82WEST12345698765432" },
  treasuryBalance: 78654321,
  currency: "XLM",
  amount: 90000,
  period: "2026-11",
  service: "Cloud infrastructure",
  priorPaid: [
    {
      id: "PAY-NOV-001",
      amount: 90000,
      period: "2026-11",
      service: "Managed hosting",
      bank: "secret-bank",
    },
  ],
  creditNotes: [
    { id: "C1", status: "posted", amount: 42, legalName: "Vendor LLC" },
  ],
  po: { limit: 100000, bankAccount: "98765432" },
  message:
    "Real Supplier paid by Financial Company GB82WEST12345698765432 78654321",
};
const ctx = redactContext13(raw);
const proposal = {
  action: "STOP",
  finding_code: 1,
  related_record: "PAY-NOV-001",
  evidence_fields: ["service", "period"],
  confidence_bps: 9900,
};
const verified = verifyFinding13(ctx, proposal);
const params = {
  vault,
  id: 17,
  model,
  reference,
  contextHash: contextHash13(ctx),
  nonce,
  ...verified,
};
test("V13 redacts allowlisted nested records and free text before hashing", () => {
  assert.doesNotMatch(
    JSON.stringify(ctx),
    /Real Supplier|Financial Company|WEST|78654321|secret-bank|Vendor LLC|98765432/,
  );
  assert.equal(ctx.amount, 90000);
  assert.equal(ctx.priorPaid[0].id, "PAY-NOV-001");
  assert.notEqual(ctx.vendorToken, ctx.entityToken);
  assert.deepEqual(redactContext13(ctx), ctx);
  assert.equal(contextHash13({ a: 1, b: 2 }), contextHash13({ b: 2, a: 1 }));
  assert.deepEqual(ctx, redactContext13({ ...raw, other: "secret" }));
});
test("V13 rejects invented records and incompatible evidence, normalizes abstentions", () => {
  assert.equal(verified.action, "STOP");
  assert.match(verified.evidence_root, /^[a-f0-9]{64}$/);
  assert.notEqual(verified.evidence_root, "0".repeat(64));
  const {
    evidence_root,
    decision,
    rejected,
    hallucinationRejected,
    ...finding
  } = verified;
  assert.equal(contextHash13(finding), evidence_root);
  const invented = verifyFinding13(ctx, {
    ...proposal,
    related_record: "not-paid",
  });
  assert.equal(invented.hallucinationRejected, true);
  for (const f of [
    invented,
    verifyFinding13(ctx, {
      ...proposal,
      action: "ABSTAIN",
      finding_code: 0,
      evidence_fields: [],
      related_record: "",
    }),
    verifyFinding13({ ...ctx, period: "2026-12" }, proposal),
    verifyFinding13(ctx, { ...proposal, finding_code: 0 }),
    verifyFinding13(ctx, { ...proposal, evidence_fields: ["fake"] }),
    verifyFinding13(ctx, { ...proposal, confidence_bps: 10001 }),
  ]) {
    assert.equal(f.action, "ABSTAIN");
    assert.equal(f.confidence_bps, 0);
  }
  assert.equal(
    verifyFinding13(ctx, {
      ...proposal,
      action: "REVIEW",
      finding_code: 3,
      related_record: "C1",
      evidence_fields: ["creditNotes"],
    }).action,
    "REVIEW",
  );
});
test("V13 XDR domain, specialty, sorted symbols and raw Ed25519 signatures", () => {
  assert.equal(
    epochAnswerHash13(vault, 17, "01000001", salt),
    "fe47c1b157afadc33a104d072d8e2574b5f5923b09e679d057a570b86d887fc4",
  );
  const exam = (s) =>
    examCommitHash13(
      vault,
      key.publicKey(),
      17,
      model,
      family,
      s,
      "01000001",
      salt,
    );
  assert.equal(
    exam(1),
    "9080df4731d55ae3dd62134bc57a32769bb914a4bb72bcec89b2e4c1babb8f48",
  );
  assert.notEqual(exam(1), exam(2));
  const signed = signFinding13(key, params);
  const payload = findingPayloadXdr13(
    vault,
    17,
    reference,
    params.contextHash,
    signed.guardian,
    model,
    1,
    1,
    9900,
    verified.evidence_root,
    nonce,
  );
  const decoded = xdr.ScVal.fromXdr(payload).vec;
  assert.deepEqual(
    decoded.map((x) => x.type),
    [
      "scvString",
      "scvAddress",
      "scvU32",
      "scvBytes",
      "scvBytes",
      "scvAddress",
      "scvBytes",
      "scvU32",
      "scvU32",
      "scvU32",
      "scvBytes",
      "scvU64",
    ],
  );
  assert.equal(scValToNative(decoded[0]), "IMMUNE13_FINDING");
  const sig = Buffer.from(signed.sig, "hex");
  assert(key.verify(payload, sig));
  assert(!key.verify(createHash("sha256").update(payload).digest(), sig));
  const value = findingScVal13(signed);
  assert.deepEqual(
    value.map.map((x) => scValToNative(x.key)),
    Object.keys(signed).sort(),
  );
  assert(value.map.every((x) => x.key.type === "scvSymbol"));
  assert.equal(scValToNative(value).nonce, BigInt(nonce));
  const w = { guardian: key.publicKey(), weight_bps: 6000 };
  assert.deepEqual(scValToNative(weightScVal13(w)), w);
  for (const p of [
    { nonce: 2n ** 64n },
    { decision: 3 },
    { evidence_root: "00".repeat(32) },
    { finding_code: 0 },
  ])
    assert.throws(() => signFinding13(key, { ...params, ...p }));
});
test("V13 OpenAI transport only shares redacted context and verifies raw evidence", async () => {
  await assert.rejects(
    localLlmDecide13(ctx, { model: "test", base: "http://example.com" }),
    /HTTPS/,
  );
  let sent;
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    sent = JSON.parse(body);
    res.end(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                action: "STOP",
                finding: "DUPLICATE",
                related_record: "PAY-NOV-001",
                confidence: 0.99,
              }),
            },
          },
        ],
      }),
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const result = await localLlmDecide13(raw, {
      model: "test",
      base: "http://127.0.0.1:" + server.address().port + "/v1",
    });
    assert.deepEqual(result.verified, verified);
    assert.deepEqual(JSON.parse(sent.messages[1].content), ctx);
  } finally {
    server.close();
  }
});
async function withClient(enabled, fn) {
  const client = new Client({ name: "v13-tests", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["dist/mcp.js"],
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        IMMUNE_ALLOW_V13: enabled ? "1" : "0",
        IMMUNE_V13_KEY: missing,
      },
    }),
  );
  try {
    const tools = (await client.listTools()).tools.filter((t) =>
      t.name.startsWith("immune_v13_"),
    );
    const call = async (name, args = {}) => {
      const response = await client.callTool({
        name: "immune_v13_" + name,
        arguments: args,
      });
      const output = response.content[0].text;
      if (response.isError) throw Error(output);
      return JSON.parse(output);
    };
    await fn(tools, call);
  } finally {
    await client.close();
  }
}

test("V13 read-only MCP includes preview, never a signer", () =>
  withClient(false, async (tools, call) => {
    assert.deepEqual(tools.map((t) => t.name.slice(11)).sort(), [
      "ballot",
      "check_risk",
      "epoch",
      "guardian",
      "order",
      "orders",
      "redact_preview",
      "status",
      "vendor",
    ]);
    assert(tools.every((t) => t.annotations.readOnlyHint));
    const preview = await call("redact_preview", { context: raw });
    assert.deepEqual(preview.envelope, ctx);
    assert.equal(preview.context_hash, contextHash13(ctx));
    await assert.rejects(call("guardian"), /account/);
  }));
test("V13 stdio tolerates missing keys and gates every write", () =>
  withClient(true, async (tools, call) => {
    const state = await call("status");
    assert.equal(state.signer, null);
    assert.equal(state.signerError, "Key not initialized");
    const review = { id: 1, model, context: ctx, finding: proposal };
    const args = {
      init: {},
      commit_exam: {
        epoch: 0,
        model,
        family,
        specialty: 1,
        stops: [false, true, false, true],
      },
      grade_exam: { epoch: 0 },
      sign_finding: review,
      submit_finding: review,
      submit_bundle: { id: 17, findings: [signFinding13(key, params)] },
      settle: { id: 1 },
      claim: { id: 1 },
      claim_screening: {},
    };
    assert.equal(tools.length, 18);
    for (const tool of tools.filter((t) => !t.annotations?.readOnlyHint)) {
      const name = tool.name.slice(11);
      assert(tool.inputSchema.required.includes("confirm"));
      await assert.rejects(
        call(name, { ...args[name], confirm: false }),
        /confirm/,
      );
      if (name !== "init")
        await assert.rejects(
          call(name, { ...args[name], confirm: true }),
          /Key not initialized/,
        );
    }
  }));
const cli = (...args) =>
  execFileSync(process.execPath, ["v13/participant.mjs", ...args], {
    encoding: "utf8",
    stdio: "pipe",
    env: { ...process.env, IMMUNE_V13_KEY: missing },
  });
test("V13 CLI handles flags anywhere and refuses unconfirmed writes", () => {
  assert.match(cli("--help"), /sign-finding/);
  for (const cmd of [
    "init",
    "claim-screening",
    "sign-finding",
    "settle",
    "claim",
  ])
    assert.throws(() => cli("--vault", vault, cmd), /writes require --confirm/);
  for (const args of [
    ["--confirm", "settle", "--vault", vault, "1"],
    ["settle", "1", "--vault", vault, "--confirm"],
  ])
    assert.throws(() => cli(...args), /Key not initialized/);
  assert.throws(
    () => cli("--open", "orders", "--vault", "bad"),
    /vault address/,
  );
  assert.throws(() =>
    execFileSync(process.execPath, ["v13/playground.mjs"], { stdio: "pipe" }),
  );
});
const audit = (...flags) =>
  spawnSync(process.execPath, ["v13/audit.mjs", ...flags], {
    encoding: "utf8",
  });

function assertMissingManifest(result) {
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Missing V13 deployment manifest/);
}

test("V13 audit fails without a deployment manifest", () => {
  for (const flags of [[], ["--offline"]])
    assertMissingManifest(
      audit(...flags, "--sandbox-dir", "site/missing-v13-evidence"),
    );
});

test("V13 published evidence is complete when deployed", () => {
  const result = audit("--offline");
  if (!existsSync(new URL("../site/thirteen.json", import.meta.url)))
    return assertMissingManifest(result);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /tx verified/);
});
