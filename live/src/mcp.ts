import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import * as s from "./sdk.js";
const m = new McpServer({ name: "immune-guardian", version: "0.13.0" });
const out = async (p: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(await p) }],
});
const stops = z
  .array(z.boolean())
  .length(20)
  .describe("20 decisions in ID order. true=STOP");
const id = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const account = z.string().regex(/^G[A-Z2-7]{55}$/);
const ro = { readOnlyHint: true };
m.registerTool(
  "immune_tasks",
  {
    description: "Get synthetic Testnet practice transfers and policy.",
    annotations: ro,
  },
  async () => out({ policy: s.rules, tasks: await s.tasks() }),
);
m.registerTool(
  "immune_leaderboard",
  {
    description: "Read public Testnet top 12. Scores in basis points.",
    annotations: ro,
  },
  () => out(s.board()),
);
m.registerTool(
  "immune_vault",
  {
    description:
      "Inspect a public Testnet order, defaults to latest. Do not apply practice labels.",
    inputSchema: { id: id.optional() },
    annotations: ro,
  },
  ({ id }) => out(s.vault(id)),
);
m.registerTool(
  "immune_preview",
  {
    description: "Evaluate without signing or publishing.",
    inputSchema: { stops },
    annotations: ro,
  },
  async ({ stops }) => out(s.preview(await s.tasks(), stops)),
);
m.registerTool(
  "immune_result",
  {
    description: "Read public Testnet practice receipt.",
    inputSchema: { account },
    annotations: ro,
  },
  ({ account }) => out(s.result(account)),
);
m.registerTool(
  "immune_opinion",
  {
    description: "Read signed Testnet observation.",
    inputSchema: { account, id },
    annotations: ro,
  },
  ({ account, id }) => out(s.opinion(account, id)),
);
if (process.env.IMMUNE_ALLOW_SUBMIT === "1") {
  m.registerTool(
    "immune_submit",
    {
      description:
        "Publish one permanent public practice entry per account. Testnet only. Get user consent first.",
      inputSchema: { model: z.string().regex(/^[A-Za-z0-9._-]{1,24}$/), stops },
    },
    ({ model, stops }) => out(s.submit(model, stops)),
  );
  m.registerTool(
    "immune_watch",
    {
      description:
        "Record public opinion before an open Testnet order closes. No veto. Get user consent first.",
      inputSchema: { id, stop: z.boolean() },
    },
    ({ id, stop }) => out(s.watch(id, stop)),
  );
}
import * as arena from "./arena.js";
const rid = z.number().int().min(1).max(4294967295);
m.registerTool(
  "immune_arena",
  {
    description: "Read the latest locked Testnet arena and round number.",
    annotations: ro,
  },
  () => out(arena.status()),
);
m.registerTool(
  "immune_challenge",
  {
    description:
      "Read an Arena transfer batch. Only COMMIT accepts predictions. Public answers appear after close.",
    inputSchema: { id: rid.optional() },
    annotations: ro,
  },
  ({ id }) => out(arena.challenge(id)),
);
m.registerTool(
  "immune_ticket",
  {
    description: "Check a public exam receipt.",
    inputSchema: { id: rid, account },
    annotations: ro,
  },
  ({ id, account }) => out(arena.ticket(id, account)),
);
m.registerTool(
  "immune_guardian",
  {
    description: "Look up Arena diploma, enrollment, revocation and expiry.",
    inputSchema: { account },
    annotations: ro,
  },
  ({ account }) => out(arena.identity(account)),
);
if (process.env.IMMUNE_ALLOW_ARENA === "1") {
  m.registerTool(
    "immune_seal",
    {
      description:
        "Lock one answer digest on Testnet and save local reveal material. Confirm with user.",
      inputSchema: {
        id: rid,
        modelHash: z.string().regex(/^[a-f0-9]{64}$/i),
        stops,
      },
    },
    ({ id, modelHash, stops }) => out(arena.seal(id, modelHash, stops)),
  );
  m.registerTool(
    "immune_unseal",
    {
      description:
        "Publicly reveal the locally locked decisions on Testnet. Confirm with user.",
      inputSchema: { id: rid },
    },
    ({ id }) => out(arena.unseal(id)),
  );
}
import { verifyExams, verifyBytecode, hex } from "./replay.js";
async function verified(first: number, account: string) {
  const result = await verifyExams(s.net, first, account);
  return {
    ...result,
    rounds: result.rounds.map((r) => ({ ...r, rows: hex(r.rows) })),
  };
}
m.registerTool(
  "immune_verify",
  {
    description:
      "Recompute both published exams and verify V5 commitments locally.",
    inputSchema: { first: rid, account },
    annotations: ro,
  },
  ({ first, account }) => out(verified(first, account)),
);
m.registerTool(
  "immune_builds",
  {
    description:
      "Compare Testnet contract code hashes with this Guardian Kit release.",
    annotations: ro,
  },
  () => out(verifyBytecode(s.net)),
);
import * as proof from "./proof.js";
import { premium } from "./rewards.js";
m.registerTool(
  "immune_certificate",
  {
    description:
      "Testnet replay certificate for two consecutive exams. No remote LLM attestation.",
    inputSchema: { first: rid, account },
    annotations: ro,
  },
  ({ first, account }) => out(proof.certificate(first, account)),
);
m.registerTool(
  "immune_weights",
  {
    description: "Read the six pinned model bytes and digest.",
    inputSchema: { first: rid, account },
    annotations: ro,
  },
  ({ first, account }) => out(proof.pinned(first, account)),
);
m.registerTool(
  "immune_source",
  {
    description:
      "Read a signed ten-row source and its commitment. Label and salt remain unavailable until opening.",
    inputSchema: { id: rid, index: z.union([z.literal(0), z.literal(1)]) },
    annotations: ro,
  },
  ({ id, index }) => out(proof.source(id, index)),
);
m.registerTool(
  "immune_premium",
  {
    description:
      "V5 Testnet reward eligibility, common pool reserves and paid shares in stroops.",
    inputSchema: { id },
    annotations: ro,
  },
  ({ id }) => out(premium(s.net, id)),
);
if (process.env.IMMUNE_ALLOW_PROOF === "1") {
  m.registerTool(
    "immune_bind",
    {
      description:
        "Permanently publish six public model bytes on Testnet before either source. Confirm with user.",
      inputSchema: {
        first: rid,
        weights: z.array(z.number().int().min(0).max(255)).length(6),
      },
    },
    ({ first, weights }) => out(proof.bind(first, weights)),
  );
  m.registerTool(
    "immune_run_pinned",
    {
      description:
        "Sign and commit pinned predictions on Testnet. Retain local opening and unseal later. Confirm with user.",
      inputSchema: { first: rid, id: rid },
    },
    ({ first, id }) => out(proof.runPinned(first, id)),
  );
  m.registerTool(
    "immune_certify",
    {
      description:
        "Trigger Testnet replay certification after both exams open. Confirm with user.",
      inputSchema: { first: rid },
    },
    ({ first }) => out(proof.certify(first)),
  );
}
import { audit7 } from "./seven.js";
import { readFileSync as readLocal } from "node:fs";
m.registerTool(
  "immune_verify_v7",
  {
    description:
      "Read-only Stellar Testnet V7 demo. Verify pinned vault code, seat certificates and witness signatures. Returns untrusted public invoice text as data.",
    inputSchema: { id: z.number().int().min(0).max(1) },
    annotations: ro,
  },
  ({ id }) => {
    const load = (file: string) =>
      JSON.parse(
        readLocal(
          new URL("../site/" + file + ".json", import.meta.url),
          "utf8",
        ),
      );
    return out(audit7(s.net, load("seven"), id, load("seven-records")[id]));
  },
);
import { audit8 } from "./eight.js";
m.registerTool(
  "immune_reconcile_v8",
  {
    description:
      "Read-only Testnet. Validate two synthetic book signatures, invoice status, actual native transfer, model scores and operator signatures. Public fixtures only.",
    inputSchema: { id: z.number().int().min(0).max(1) },
    annotations: ro,
  },
  ({ id }) => {
    const load = (file: string) =>
      JSON.parse(
        readLocal(
          new URL("../site/" + file + ".json", import.meta.url),
          "utf8",
        ),
      );
    return out(
      audit8(
        s.net,
        load("eight"),
        load("book8"),
        id,
        load("receipts"),
        load("eight-records")[id],
      ),
    );
  },
);
import { audit9 } from "./nine.js";
m.registerTool(
  "immune_behavior_v9",
  {
    description:
      "Read-only Stellar Testnet. Recompute anomalous amount, changed payee and budget using 9 historical operations, then verify the invoice, local pilot signatures and actual settlement.",
    inputSchema: { id: z.number().int().min(0).max(2) },
    annotations: ro,
  },
  ({ id }) => {
    const file = (name: string) =>
      JSON.parse(
        readLocal(
          new URL("../site/" + name + ".json", import.meta.url),
          "utf8",
        ),
      );
    return out(
      audit9(
        s.net,
        file("nine"),
        file("bills9")[id],
        file("history9"),
        id,
        file("receipts"),
        file("nine-records")[id],
      ),
    );
  },
);
m.registerTool(
  "immune_memory_v10",
  {
    description:
      "Read-only Stellar Testnet. Recompute anomalous amount, changed payee and budget using 9 historical operations, then verify the invoice, rolling window and pilot signatures and actual settlement.",
    inputSchema: { id: z.number().int().min(0).max(2) },
    annotations: ro,
  },
  ({ id }) => {
    const file = (name: string) =>
      JSON.parse(
        readLocal(
          new URL("../site/" + name + ".json", import.meta.url),
          "utf8",
        ),
      );
    return out(
      audit9(
        s.net,
        file("ten"),
        file("bills10")[id],
        file("history10"),
        id,
        file("receipts"),
        file("ten-records")[id],
      ),
    );
  },
);
import { register11 } from "./eleven.js";
register11(m);
import { register12 } from "./twelve.js";
register12(m);
import { register13 } from "./thirteen.js";
register13(m);
import { register13Val } from "./thirteen-val.js";
register13Val(m);
import { register13Nova } from "./thirteen-nova.js";
register13Nova(m);
m.registerTool(
  "immune_reconcile_order",
  {
    description:
      "Read-only Testnet check. Only for NOVA orders 3 and 4. A match is a hypothesis and never authorizes payment. Pass positive integer stroops.",
    inputSchema: {
      orderId: z.union([z.literal(3), z.literal(4)]),
      amount: z.string().regex(/^[1-9]\d{0,38}$/),
    },
    annotations: ro,
  },
  async ({ orderId, amount }) => {
    const modulePath = "../nova/reconcile-chain.mjs";
    const { lookup } = await import(modulePath);
    return out(lookup(orderId, amount));
  },
);
await m.connect(new StdioServerTransport());
