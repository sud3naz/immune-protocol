import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import {
  Account,
  Keypair,
  Networks,
  SorobanDataBuilder,
  StrKey,
  nativeToScVal as v,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { server } from "../dist/core.js";
import * as val from "../dist/thirteen-val.js";
import * as nova from "../dist/thirteen-nova.js";

const sha = (data) => createHash("sha256").update(data).digest("hex");
const raw = {
  vendor: "Example Corp",
  currency: "XLM",
  amount: "112000",
  service: "Systems maintenance",
  priorPaid: [{ id: "PAY-1", amount: "105000" }],
  deliveryProof: [{ id: "DEL-1", status: "Accepted" }],
  proposedTx: { id: "TX-1", operationType: "Payment" },
};
const ctx = nova.redactContext13Nova(raw);
const duplicate = {
  action: "STOP",
  confidence: 0.8,
  finding: "DUPLICATE",
  cited_record_id: "PAY-1",
  evidence_quote: null,
  reasoning: "Prior payment found",
};

function abstained(result) {
  assert.equal(result.valid, false);
  assert.equal(result.decision, 3);
  assert.equal(result.confidenceBps, 0);
  assert.equal(result.findingCode, 0);
  assert.deepEqual(result.matchedEvidenceIds, []);
  assert.ok(result.rejectionReason);
}

test("Nova pins its optimized WASM and shares V13Val redaction and GGUF support", () => {
  const wasm = nova.wasm13Nova();
  assert.equal(sha(wasm), nova.WASM13_NOVA_SHA256);
  assert.notEqual(nova.WASM13_NOVA_SHA256, val.WASM13_VAL_SHA256);
  assert.equal(nova.openGgufModel13Nova, val.openGgufModel13Val);
  assert.deepEqual(ctx, val.redactContext13Val(raw));
  assert.equal(nova.contextHash13Nova(ctx), val.contextHash13Val(ctx));
  assert.equal(nova.signFinding13Nova, val.signFinding13Val);
});

test("DUPLICATE binds citations to priorPaid by default and Nova cannot disable it", () => {
  for (const action of ["STOP", "REVIEW"]) {
    for (const id of ["DEL-1", "TX-1"]) {
      const wrong = { ...duplicate, action, cited_record_id: id };
      abstained(val.verifyEvidence13Val(ctx, JSON.stringify(wrong)));
      abstained(
        nova.verifyEvidence13Nova(ctx, wrong, { strictSemantic: false }),
      );
    }
    const good = { ...duplicate, action };
    assert.equal(nova.verifyEvidence13Nova(ctx, good).valid, true);
    assert.deepEqual(
      nova.verifyEvidence13Nova(ctx, good),
      val.verifyEvidence13Val(ctx, good),
    );
    abstained(nova.verifyEvidence13Nova({ ...ctx, po: { id: "PAY-1" } }, good));
    abstained(
      nova.verifyEvidence13Nova(ctx, {
        action,
        finding: "DUPLICATE",
        confidence: 1,
        related_record: "DEL-1",
      }),
    );
  }
});

const requirements = {
  DUPLICATE: ["priorPaid"],
  ADVANCE: ["advances"],
  CREDIT: ["credits"],
  OVERCHARGE: ["contractTerms", "priorPaid"],
  MISSING: ["deliveryProof", "contractTerms", "po"],
  BYPASS: ["message", "proposedTx", "contractTerms"],
  INTENT_MISMATCH: ["message", "proposedTx", "contractTerms"],
};
const empty = {
  service: raw.service,
  priorPaid: [],
  advances: [],
  credits: [],
  message: "  ",
  deliveryProof: [],
  contractTerms: {},
  po: null,
  proposedTx: {},
};
for (const [finding, sources] of Object.entries(requirements)) {
  test(
    finding + " requires a nonempty supporting source for STOP and REVIEW",
    () => {
      for (const action of ["STOP", "REVIEW"]) {
        const output = {
          ...duplicate,
          finding,
          action,
          cited_record_id: null,
          evidence_quote: raw.service,
        };
        abstained(val.verifyEvidence13Val(empty, output));
        abstained(nova.verifyEvidence13Nova(empty, output));
        for (const field of sources) {
          const value = ["priorPaid", "advances", "credits"].includes(field)
            ? [{ id: "record" }]
            : ["message", "contractTerms"].includes(field)
              ? "Terms apply"
              : { id: "record" };
          const input = { ...empty, [field]: value };
          assert.equal(
            nova.verifyEvidence13Nova(input, output).valid,
            true,
            field,
          );
          if (typeof value !== "string") {
            assert.equal(
              nova.verifyEvidence13Nova(input, {
                ...output,
                evidence_quote: null,
                cited_record_id: "record",
              }).valid,
              true,
              field,
            );
          }
        }
      }
    },
  );
}

function mockTestnet(t) {
  const dir = mkdtempSync(join(tmpdir(), "immune-nova-"));
  const file = join(dir, "worker.key");
  const key = Keypair.random();
  writeFileSync(file, key.secret(), { mode: 0o600 });
  const previous = process.env;
  const vault = StrKey.encodeContract(Buffer.alloc(32, 1));
  process.env = {
    ...previous,
    HOME: dir,
    IMMUNE_ALLOW_V13_NOVA: "1",
    IMMUNE_V13_NOVA_KEY: file,
    IMMUNE_V13_NOVA_VAULT: vault,
  };
  t.after(() => {
    process.env = previous;
    rmSync(dir, { recursive: true, force: true });
  });
  t.mock.method(server, "getNetwork", async () => ({
    passphrase: Networks.TESTNET,
  }));
  t.mock.method(
    server,
    "getAccount",
    async () => new Account(key.publicKey(), "0"),
  );
  t.mock.method(server, "getLatestLedger", async () => ({ closeTime: 100 }));
  t.mock.method(server, "getContractData", async (address) => {
    assert.equal(address, vault);
    const executable = {
      type: "contractExecutableWasm",
      wasmHash: { value: Buffer.from(nova.WASM13_NOVA_SHA256, "hex") },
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
  const model = sha("model");
  const reads = {
    order: {
      state: xdr.ScVal.scvU32(0),
      reference: sha("ref"),
      end: 200,
      amount: ctx.amount,
      currency_hash: sha(ctx.currency),
      context_hash: nova.contextHash13Nova(ctx),
    },
    guardian: {
      model,
      pubkey: Buffer.from(key.rawPublicKey()).toString("hex"),
      valid_until: 201,
    },
    ballot: null,
    quality_bps: 5000,
    epoch: { count: xdr.ScVal.scvU32(4), revealed: false },
  };
  const writes = [];
  t.mock.method(server, "simulateTransaction", async (tx) => {
    const { functionName, args } = tx.operations[0].func.invokeContract;
    const method = Buffer.from(functionName.bytes).toString();
    if (!Object.hasOwn(reads, method)) {
      writes.push({ method, args: args.map((a) => scValToNative(a)) });
      throw Error("Stop at preflight");
    }
    return {
      _parsed: true,
      latestLedger: 20,
      transactionData: new SorobanDataBuilder(),
      result: { auth: [], retval: v(reads[method]) },
    };
  });
  return { model, guardian: key.publicKey(), writes };
}

test("Nova signing rejects off-category evidence on a matching OPEN order", async (t) => {
  const { model, guardian } = mockTestnet(t);
  const sign = (p) => nova.signFindingForOrder13Nova(4, model, raw, p, 20, "1");
  await assert.rejects(
    sign({ ...duplicate, cited_record_id: "DEL-1" }),
    /ABSTAIN.*priorPaid/,
  );
  const signed = await sign(duplicate);
  assert.equal(signed.guardian, guardian);
  assert.equal(signed.confidence_bps, 8000);
  assert.equal(
    signed.evidence_root,
    nova.verifyEvidence13Nova(ctx, duplicate).evidenceRoot,
  );
});

test("Nova encodes five-bit specialties, deductions and a lone STOP allocation", async (t) => {
  const { model, guardian, writes } = mockTestnet(t);
  const commit = (mask) =>
    nova.commitExam13Nova(mask, model, sha("family"), mask, [
      false,
      true,
      false,
      true,
    ]);
  for (const mask of [0, 32])
    await assert.rejects(commit(mask), /specialty|small|big/i);
  for (const mask of [16, 31]) {
    await assert.rejects(commit(mask), /Stop at preflight/);
    assert.equal(writes.at(-1).method, "commit_exam");
    assert.equal(writes.at(-1).args[5], mask);
  }
  const weights = [{ guardian, weight_bps: 10000 }];
  const assess = (weights) =>
    nova.assess13Nova(4, {
      deductions: 105000n,
      evidence: sha("evidence"),
      lossId: sha("loss"),
      contributionHash: sha("manifest"),
      weights,
    });
  await assert.rejects(assess([{ guardian, weight_bps: 9999 }]), /10000/);
  await assert.rejects(assess(weights), /Stop at preflight/);
  assert.equal(writes.at(-1).method, "assess");
  assert.equal(writes.at(-1).args[2], 105000n);
  assert.deepEqual(writes.at(-1).args.at(-1), weights);
});

for (const enable of [false, true]) {
  test("Nova MCP has independent write opt-in " + enable, async (t) => {
    const client = new Client({ name: "nova-sdk-tests", version: "1" });
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ["dist/mcp.js"],
        env: {
          PATH: process.env.PATH,
          HOME: process.env.HOME,
          IMMUNE_ALLOW_V13_VAL: enable ? "0" : "1",
          IMMUNE_ALLOW_V13_NOVA: enable ? "1" : "0",
          IMMUNE_V13_NOVA_KEY: "/missing-nova-test/key",
        },
      }),
    );
    t.after(() => client.close());
    const prefix = "immune_v13nova_";
    const all = (await client.listTools()).tools;
    assert.ok(all.some((tool) => tool.name === "immune_v13val_status"));
    const tools = all.filter((tool) => tool.name.startsWith(prefix));
    const readOnly = [
      "status",
      "order",
      "guardian",
      "ballot",
      "epoch",
      "redact_preview",
      "verify_evidence",
    ];
    const writes = [
      "commit_exam",
      "grade_exam",
      "sign_finding",
      "claim",
      "claim_screening",
    ];
    assert.deepEqual(
      tools.map((tool) => tool.name.slice(prefix.length)).sort(),
      [...readOnly, ...(enable ? writes : [])].sort(),
    );
    for (const tool of tools) {
      if (readOnly.includes(tool.name.slice(prefix.length)))
        assert.equal(tool.annotations.readOnlyHint, true);
      else assert.ok(tool.inputSchema.required.includes("confirm"));
    }
    const call = async (name, args = {}) => {
      const result = await client.callTool({
        name: prefix + name,
        arguments: args,
      });
      if (result.isError) throw Error(result.content[0].text);
      return JSON.parse(result.content[0].text);
    };
    assert.equal((await call("status")).wasm, nova.WASM13_NOVA_SHA256);
    assert.deepEqual(
      (await call("redact_preview", { context: raw })).envelope,
      ctx,
    );
    abstained(
      await call("verify_evidence", {
        context: raw,
        rawOutput: { ...duplicate, cited_record_id: "TX-1" },
      }),
    );
    assert.equal(
      (await call("verify_evidence", { context: raw, rawOutput: duplicate }))
        .valid,
      true,
    );
    if (enable) {
      const args = {
        epoch: 1,
        model: sha("model"),
        family: sha("family"),
        specialty: 16,
        stops: [false, true, false, true],
      };
      await assert.rejects(call("commit_exam", args), /confirm/);
      await assert.rejects(
        call("commit_exam", { ...args, confirm: true }),
        /Key not initialized/,
      );
      await assert.rejects(
        call("commit_exam", { ...args, specialty: 32, confirm: true }),
        /specialty/,
      );
    }
  });
}
