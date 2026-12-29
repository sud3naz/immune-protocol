import {
  Contract,
  Keypair,
  StrKey,
  nativeToScVal as v,
  xdr,
} from "@stellar/stellar-sdk";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createHash, randomBytes } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { z } from "zod";
import { addr, preflightRead, read, server } from "./core.js";
import { net } from "./sdk.js";
import { pinnedCode, u } from "./seven.js";
import {
  clean13,
  contextHash13,
  examCommitHash13,
  findingScVal13,
  signFinding13,
  submit13,
  testnet13,
  weightScVal13,
  type SignedFinding,
} from "./thirteen.js";

import {
  openGgufModel13Val,
  redactContext13Val as redactContext13Nova,
  verifyEvidence13Val,
} from "./thirteen-val.js";

export { openGgufModel13Val as openGgufModel13Nova, redactContext13Nova };

// Nova has no historical replay mode. Signing and MCP use this same verifier.
export function verifyEvidence13Nova(context: unknown, rawOutput: unknown) {
  return verifyEvidence13Val(context, rawOutput, { strictSemantic: true });
}

// GuardiansV13Nova uses the same IMMUNE13_FINDING tuple and exam commitment as V13.
export {
  contextHash13 as contextHash13Nova,
  signFinding13 as signFinding13Nova,
};
export const WASM13_NOVA_SHA256 =
  "58b2ab6b0d5d345d61e757d24a7fe6100af3a93853e3d18f9034871235629b30";
const sha = (data: string | Uint8Array) =>
  createHash("sha256").update(data).digest("hex");
export function wasm13Nova() {
  const local = new URL("../immune_v13_nova.wasm", import.meta.url);
  const wasm = readFileSync(
    existsSync(local)
      ? local
      : new URL("../../immune_v13_nova.wasm", import.meta.url),
  );
  if (sha(wasm) !== WASM13_NOVA_SHA256)
    throw Error("V13Nova WASM SHA-256 mismatch");
  return wasm;
}

const object = z.record(z.string(), z.unknown());
const money = z.union([
  z.number().int().nonnegative().safe(),
  z.string().regex(/^\d{1,39}$/),
]);
const id = z.number().int().min(0).max(0xffffffff);
const account = z
  .string()
  .refine(
    (s) => StrKey.isValidEd25519PublicKey(s),
    "Expected a Stellar G account",
  );
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const uint = (n: number) => u(id.parse(n));
const bytes = (s: string) => v(Buffer.from(hash.parse(s), "hex"));
type Amount = string | number | bigint;
function stroops(n: Amount, allowZero = false) {
  const value = BigInt(money.parse(typeof n === "bigint" ? String(n) : n));
  if ((!allowZero && !value) || value >= 1n << 127n)
    throw Error("Invalid i128 stroops");
  return v(value, { type: "i128" });
}

function vault() {
  const address = process.env.IMMUNE_V13_NOVA_VAULT;
  if (!address || !StrKey.isValidContract(address))
    throw Error("Set IMMUNE_V13_NOVA_VAULT to a valid C address");
  return address;
}
const enabled = () => process.env.IMMUNE_ALLOW_V13_NOVA === "1";
function requireWrite() {
  if (!enabled())
    throw Error("Set IMMUNE_ALLOW_V13_NOVA=1 to sign or transact");
}
const root = () => join(homedir(), ".immune-v13-nova");
function signer() {
  requireWrite();
  const path =
    process.env.IMMUNE_V13_NOVA_KEY || join(root(), "participant.key");
  if (!isAbsolute(path))
    throw Error("Use an absolute path for IMMUNE_V13_NOVA_KEY");
  if (!existsSync(path)) throw Error("Key not initialized");
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.mode & 0o077)
    throw Error("Use a private Testnet key file with mode 600");
  return Keypair.fromSecret(readFileSync(path, "utf8").trim());
}

async function query(method: string, ...args: xdr.ScVal[]) {
  const { data, ledger } = await read<unknown>(
    { ...net, vault: vault() },
    "vault",
    method,
    ...args,
  );
  return { data: clean13(data), ledger };
}

// Keep all three archive entries (envelope, result and result metadata).
export async function submit13Nova(...args: Parameters<typeof submit13>) {
  requireWrite();
  return submit13(...args);
}
async function send(key: Keypair, method: string, ...args: xdr.ScVal[]) {
  const address = vault();
  await preflightRead(() => pinnedCode(address, WASM13_NOVA_SHA256));
  return submit13Nova(key, new Contract(address).call(method, ...args));
}
export async function status13Nova() {
  let publicKey = null,
    signerError;
  if (enabled()) {
    try {
      publicKey = signer().publicKey();
    } catch (error) {
      signerError = error instanceof Error ? error.message : "Invalid key";
    }
  }
  const state = { signer: publicKey, signerError, wasm: WASM13_NOVA_SHA256 };
  if (!process.env.IMMUNE_V13_NOVA_VAULT) return { ...state, deployed: false };
  const address = vault();
  await preflightRead(() => pinnedCode(address, WASM13_NOVA_SHA256));
  return {
    ...state,
    deployed: true,
    vault: address,
    ...(await query("policy")),
  };
}
export async function order13Nova(i: number) {
  const { data, ledger } = await query("order", uint(i));
  return { ...data, id: i, ledger };
}
export async function guardian13Nova(g = signer().publicKey()) {
  const who = addr(account.parse(g));
  const [guardian, quality] = await Promise.all([
    query("guardian", who),
    query("quality_bps", who),
  ]);
  return {
    ledger: guardian.ledger,
    account: g,
    credential: guardian.data,
    quality_bps: quality.data,
    eligible: quality.data > 0,
  };
}
export const epoch13Nova = (epoch: number) => query("epoch", uint(epoch));
export const ballot13Nova = (i: number, g: string) =>
  query("ballot", uint(i), addr(account.parse(g)));

const specialtyType = z.number().int().min(1).max(31);
function opening(g: string, epoch: number) {
  return join(
    root(),
    "openings",
    [vault(), account.parse(g), id.parse(epoch)].join("-") + ".json",
  );
}
export async function commitExam13Nova(
  epoch: number,
  model: string,
  family: string,
  specialty: number,
  stops: boolean[],
) {
  const key = signer(),
    g = key.publicKey(),
    file = opening(g, epoch);
  hash.parse(model);
  hash.parse(family);
  specialtyType.parse(specialty);
  const { data: exam } = await epoch13Nova(epoch);
  if (!exam || exam.revealed) throw Error("Unknown or revealed epoch");
  const answers = Buffer.from(
    z.array(z.boolean()).length(exam.count).parse(stops).map(Number),
  ).toString("hex");
  const attempt = { model, family, specialty, answers };
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  if (!existsSync(file))
    writeFileSync(
      file,
      JSON.stringify({ ...attempt, salt: randomBytes(32).toString("hex") }),
      { flag: "wx", mode: 0o600 },
    );
  const { salt, ...saved } = JSON.parse(readFileSync(file, "utf8"));
  if (contextHash13(saved) !== contextHash13(attempt))
    throw Error("Different exam opening already saved");
  const commit = examCommitHash13(
    vault(),
    g,
    epoch,
    model,
    family,
    specialty,
    answers,
    hash.parse(salt),
  );
  return send(
    key,
    "commit_exam",
    addr(g),
    v(key.rawPublicKey()),
    uint(epoch),
    bytes(model),
    bytes(family),
    uint(specialty),
    bytes(commit),
  );
}
export async function gradeExam13Nova(epoch: number) {
  const key = signer(),
    g = key.publicKey();
  const { answers, salt } = JSON.parse(readFileSync(opening(g, epoch), "utf8"));
  const { data: exam } = await epoch13Nova(epoch);
  if (!exam?.revealed) throw Error("Wait for the epoch reveal");
  if (!/^(00|01)+$/.test(answers) || answers.length !== 2 * exam.count)
    throw Error("Invalid exam answers");
  return send(
    key,
    "grade_exam",
    addr(g),
    uint(epoch),
    v(Buffer.from(answers, "hex")),
    bytes(salt),
  );
}

export async function signFindingForOrder13Nova(
  i: number,
  model: string,
  context: unknown,
  rawOutput: unknown,
  minLedger?: number,
  nonce?: string | number,
) {
  const key = signer(),
    g = key.publicKey(),
    address = vault();
  await testnet13();
  await preflightRead(() => pinnedCode(address, WASM13_NOVA_SHA256));
  const bill = await order13Nova(i);
  const observedLedger = id.parse(bill.ledger);
  if (minLedger !== undefined && observedLedger < id.parse(minLedger))
    throw Error("Order predates queue ledger");
  if (bill.state !== 0) throw Error("Order is not OPEN");
  const ctx = redactContext13Nova(context);
  const contextHash = contextHash13(ctx);
  if (
    contextHash !== bill.context_hash ||
    String(ctx.amount) !== bill.amount ||
    sha(ctx.currency) !== bill.currency_hash
  )
    throw Error("Context hash, amount or currency mismatch");
  const verified = verifyEvidence13Nova(ctx, rawOutput);
  if (!verified.valid) {
    console.warn("V13Nova ABSTAIN", {
      id: i,
      observedLedger,
      reason: verified.rejectionReason,
      evidenceRoot: verified.evidenceRoot,
    });
    throw Error("ABSTAIN: " + verified.rejectionReason);
  }
  const [guardian, ballot, latest] = await Promise.all([
    guardian13Nova(g),
    ballot13Nova(i, g),
    preflightRead(() => server.getLatestLedger()),
  ]);
  if (BigInt(latest.closeTime) >= BigInt(bill.end))
    throw Error("Voting is closed");
  if (ballot.data) throw Error("Guardian already voted");
  if (
    !guardian.eligible ||
    guardian.credential?.model !== model ||
    guardian.credential.pubkey !==
      Buffer.from(key.rawPublicKey()).toString("hex") ||
    BigInt(guardian.credential.valid_until) <= BigInt(bill.end)
  )
    throw Error("Invalid guardian credential for this model or voting window");
  const signed = signFinding13(key, {
    vault: address,
    id: i,
    model,
    reference: bill.reference,
    contextHash,
    nonce,
    decision: verified.decision,
    finding_code: verified.findingCode,
    confidence_bps: verified.confidenceBps,
    evidence_root: verified.evidenceRoot,
  });
  return { ...signed, observedLedger, verified };
}
export async function submitBundle13Nova(i: number, findings: SignedFinding[]) {
  if (!findings.length || findings.length > 16)
    throw Error("Expected 1 to 16 findings");
  return send(
    signer(),
    "submit_findings_bundle",
    uint(i),
    xdr.ScVal.scvVec(findings.map(findingScVal13)),
  );
}
export async function queueOrder13Nova(p: {
  vendorId: string;
  reference: string;
  payee: string;
  amount: Amount;
  contextHash: string;
  currencyHash: string;
  baselineBlocked: boolean;
  baselineHash: string;
}) {
  return send(
    signer(),
    "queue",
    bytes(p.vendorId),
    bytes(p.reference),
    addr(p.payee),
    stroops(p.amount),
    bytes(p.contextHash),
    bytes(p.currencyHash),
    v(z.boolean().parse(p.baselineBlocked)),
    bytes(p.baselineHash),
  );
}
export async function settleOrder13Nova(i: number) {
  return send(signer(), "settle", uint(i));
}
export async function adjudicate13Nova(i: number, wasFraud: boolean) {
  return send(signer(), "adjudicate", uint(i), v(z.boolean().parse(wasFraud)));
}
export async function recordOutcome13Nova(
  i: number,
  g: string,
  wasFraud: boolean,
) {
  return send(
    signer(),
    "record_outcome",
    uint(i),
    addr(account.parse(g)),
    v(z.boolean().parse(wasFraud)),
  );
}
export async function assess13Nova(
  i: number,
  p: {
    priorId?: number | null;
    deductions: Amount;
    evidence: string;
    lossId: string;
    contributionHash: string;
    weights: Parameters<typeof weightScVal13>[0][];
  },
) {
  if (
    !p.weights.length ||
    p.weights.length > 16 ||
    p.weights.some(
      (w) => !Number.isInteger(w.weight_bps) || w.weight_bps <= 0,
    ) ||
    new Set(p.weights.map((w) => w.guardian)).size !== p.weights.length ||
    p.weights.reduce((total, w) => total + w.weight_bps, 0) !== 10000
  )
    throw Error("Expected distinct contribution weights totaling 10000 bps");
  return send(
    signer(),
    "assess",
    uint(i),
    p.priorId == null ? xdr.ScVal.scvVoid() : uint(p.priorId),
    stroops(p.deductions, true),
    bytes(p.evidence),
    bytes(p.lossId),
    bytes(p.contributionHash),
    xdr.ScVal.scvVec(p.weights.map(weightScVal13)),
  );
}
export async function recordNoReward13Nova(
  i: number,
  contributionHash: string,
) {
  return send(signer(), "record_no_reward", uint(i), bytes(contributionHash));
}
export async function claim13Nova(i: number) {
  const key = signer();
  return send(key, "claim", uint(i), addr(key.publicKey()));
}
export async function claimScreening13Nova() {
  const key = signer();
  return send(key, "claim_screening", addr(key.publicKey()));
}
export async function veto13Nova(i: number) {
  return send(signer(), "veto", uint(i));
}

export function register13Nova(m: McpServer) {
  const annotations = { readOnlyHint: true };
  const out = async (value: unknown) => ({
    content: [{ type: "text" as const, text: JSON.stringify(await value) }],
  });
  const context = object;
  const rawOutput = z.union([z.string(), object]);
  m.registerTool(
    "immune_v13nova_status",
    {
      description: "Read Testnet V13Nova deployment and policy.",
      annotations,
    },
    () => out(status13Nova()),
  );
  m.registerTool(
    "immune_v13nova_order",
    {
      description: "Read a V13Nova order and observed ledger.",
      annotations,
      inputSchema: { id },
    },
    (p) => out(order13Nova(p.id)),
  );
  m.registerTool(
    "immune_v13nova_guardian",
    {
      description: "Read a guardian credential and eligibility.",
      annotations,
      inputSchema: { account },
    },
    (p) => out(guardian13Nova(p.account)),
  );
  m.registerTool(
    "immune_v13nova_epoch",
    {
      description: "Read blind exam metadata and reveal status.",
      annotations,
      inputSchema: { epochId: id },
    },
    (p) => out(epoch13Nova(p.epochId)),
  );
  m.registerTool(
    "immune_v13nova_ballot",
    {
      description: "Read a guardian ballot.",
      annotations,
      inputSchema: { id, account },
    },
    (p) => out(ballot13Nova(p.id, p.account)),
  );
  m.registerTool(
    "immune_v13nova_redact_preview",
    {
      description: "Preview sanitized context and its canonical hash locally.",
      annotations,
      inputSchema: { context },
    },
    (p) => {
      const envelope = redactContext13Nova(p.context);
      return out({ envelope, context_hash: contextHash13(envelope) });
    },
  );
  m.registerTool(
    "immune_v13nova_verify_evidence",
    {
      description:
        "Check model output against sanitized context and required evidence categories. Invalid responses return ABSTAIN.",
      annotations,
      inputSchema: { context, rawOutput },
    },
    (p) =>
      out(verifyEvidence13Nova(redactContext13Nova(p.context), p.rawOutput)),
  );

  if (!enabled()) return;
  const confirm = z
    .literal(true)
    .describe("Confirm signing or submitting on Stellar Testnet");
  m.registerTool(
    "immune_v13nova_commit_exam",
    {
      description:
        "Commit ordered STOP answers and retain a private local opening.",
      inputSchema: {
        epoch: id,
        model: hash,
        family: hash,
        specialty: specialtyType,
        stops: z.array(z.boolean()).min(4).max(100),
        confirm,
      },
    },
    (p) =>
      out(commitExam13Nova(p.epoch, p.model, p.family, p.specialty, p.stops)),
  );
  m.registerTool(
    "immune_v13nova_grade_exam",
    {
      description: "Grade the worker's committed exam after reveal.",
      inputSchema: { epoch: id, confirm },
    },
    (p) => out(gradeExam13Nova(p.epoch)),
  );
  m.registerTool(
    "immune_v13nova_sign_finding",
    {
      description:
        "Check the live order, credential and evidence, then sign a finding for relay. Supply the queue ledger as minLedger.",
      inputSchema: {
        id,
        model: hash,
        context,
        rawOutput,
        minLedger: id.optional(),
        nonce: z
          .union([
            z.string().regex(/^(0|[1-9]\d{0,19})$/),
            z.number().int().safe().nonnegative(),
          ])
          .optional(),
        confirm,
      },
    },
    (p) =>
      out(
        signFindingForOrder13Nova(
          p.id,
          p.model,
          p.context,
          p.rawOutput,
          p.minLedger,
          p.nonce,
        ),
      ),
  );
  m.registerTool(
    "immune_v13nova_claim",
    {
      description: "Claim the worker's contribution reward.",
      inputSchema: { id, confirm },
    },
    (p) => out(claim13Nova(p.id)),
  );
  m.registerTool(
    "immune_v13nova_claim_screening",
    {
      description: "Claim the worker's accrued screening fees.",
      inputSchema: { confirm },
    },
    () => out(claimScreening13Nova()),
  );
}
