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

// GuardiansV13Val uses the same IMMUNE13_FINDING tuple and exam commitment as V13.
export { contextHash13 as contextHash13Val, signFinding13 as signFinding13Val };
export const WASM13_VAL_SHA256 =
  "dbdddc6c5eadc02b3410dbe199e08d16f206faf221ac5cc64492f4949c3a842f";
const sha = (data: string | Uint8Array) =>
  createHash("sha256").update(data).digest("hex");
export function wasm13Val() {
  const local = new URL("../immune_v13_val.wasm", import.meta.url);
  const wasm = readFileSync(
    existsSync(local)
      ? local
      : new URL("../../immune_v13_val.wasm", import.meta.url),
  );
  if (sha(wasm) !== WASM13_VAL_SHA256)
    throw Error("V13Val WASM SHA-256 mismatch");
  return wasm;
}

const object = z.record(z.string(), z.unknown());
const text = z.string().max(2000);
const money = z.union([
  z.number().int().nonnegative().safe(),
  z.string().regex(/^\d{1,39}$/),
]);
const row = z
  .object({
    id: text,
    amount: money,
    currency: text,
    period: text,
    service: text,
    status: text,
    kind: text,
    date: text,
    applied: money,
    remaining: money,
    approved: z.boolean(),
    limit: money,
    quantity: money,
    unitPrice: money,
  })
  .partial();
const document = row
  .extend({
    terms: text,
    description: text,
    required: z.boolean(),
    verified: z.boolean(),
    delivered: z.boolean(),
    received: z.boolean(),
    signed: z.boolean(),
    paymentTerms: text,
    deliveryRequired: z.boolean(),
    proofRequired: z.boolean(),
    maxAmount: money,
    startDate: text,
    endDate: text,
  })
  .partial();
const documents = z.union([text, document, z.array(document)]).nullable();
const change = z
  .object({
    type: text,
    action: text,
    weight: money,
    signerToken: text,
    status: text,
  })
  .partial();
const transaction = z
  .object({
    id: text,
    operationType: text,
    operation: text,
    destinationToken: text,
    assetCode: text,
    issuerStatus: text,
    assetIssuerStatus: text,
    issuerVerified: z.boolean(),
    memoStatus: text,
    memoPresent: z.boolean(),
    destinationRequiresMemo: z.boolean(),
    masterWeight: money,
    signerChanges: z.union([
      text,
      z.boolean(),
      z.array(z.union([text, change])),
      change,
    ]),
    declaredUserPurpose: text,
    declaredPurpose: text,
    userPurpose: text,
    purpose: text,
    amount: money,
    currency: text,
  })
  .partial();
const alert = z
  .object({
    id: text,
    type: text,
    status: text,
    message: text,
    contemporaneous: z.boolean(),
  })
  .partial();
const behavior = z
  .object({
    id: text,
    typicalAmountRange: z.union([
      text,
      z.tuple([money, money]),
      z.object({ min: money, max: money }),
    ]),
    typicalMin: money,
    typicalMax: money,
    typicalAmountMin: money,
    typicalAmountMax: money,
    recentTransferCount: money,
    recentVelocity: z.union([text, z.number()]),
    velocity: z.union([text, z.number()]),
    recentTransferVelocity: z.union([text, z.number()]),
    priorAlerts: z.union([money, z.array(z.union([text, alert]))]),
    priorAlertsContemporaneous: z.boolean(),
    contemporaneous: z.boolean(),
  })
  .partial()
  .transform(
    ({
      priorAlerts,
      priorAlertsContemporaneous,
      contemporaneous,
      ...stats
    }) => {
      const current = priorAlertsContemporaneous ?? contemporaneous;
      if (priorAlerts === undefined || current === false) return stats;
      if (Array.isArray(priorAlerts)) {
        const allowed = priorAlerts.filter((a) =>
          typeof a === "string" ? current : (a.contemporaneous ?? current),
        );
        if (allowed.length)
          return {
            ...stats,
            priorAlerts: allowed,
            priorAlertsContemporaneous: true,
          };
      } else if (current)
        return { ...stats, priorAlerts, priorAlertsContemporaneous: true };
      return stats;
    },
  );
const envelope = z.object({
  vendorToken: text,
  entityToken: text,
  currency: text,
  amount: money,
  period: text,
  service: text,
  priorPaid: z.array(row),
  advances: z.array(row),
  credits: z.array(row),
  po: row.nullable(),
  contractTerms: documents,
  deliveryProof: documents,
  proposedTx: transaction.nullable(),
  behavioralStats: behavior.nullable(),
  message: text,
});

function redactor(raw: unknown) {
  const secrets = new Set<string>();
  function collect(value: unknown, sensitive = false) {
    if (value && typeof value === "object") {
      for (const [key, child] of Object.entries(value))
        collect(
          child,
          sensitive ||
            /bank|iban|swift|account|routing|balance|treasury|legal|name|email|secret|password|private[_-]?key|api[_-]?key|seed|addSigner|^(vendor|supplier|company|entity|destination|issuer|vendorId|entityId)$/i.test(
              key,
            ),
        );
    } else if (
      sensitive &&
      (typeof value === "string" || typeof value === "number") &&
      String(value).trim()
    ) {
      secrets.add(String(value).trim());
    }
  }
  collect(raw);
  const patterns = [...secrets]
    .sort((a, b) => b.length - a.length)
    .map(
      (s) =>
        new RegExp(
          s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"),
          "gi",
        ),
    );
  return (key: string, value: unknown) => {
    if (typeof value !== "string") return value;
    if (
      [
        "vendorToken",
        "entityToken",
        "destinationToken",
        "signerToken",
      ].includes(key) &&
      /^[0-9a-f]{64}$/.test(value)
    )
      return value;
    if (
      [
        "amount",
        "limit",
        "applied",
        "remaining",
        "maxAmount",
        "unitPrice",
        "quantity",
        "typicalMin",
        "typicalMax",
        "typicalAmountMin",
        "typicalAmountMax",
        "min",
        "max",
      ].includes(key) &&
      /^\d+$/.test(value)
    )
      return value;
    let s = value
      .replace(/[\w.+%-]+@[\w.-]+\.[a-z]{2,}/gi, "[redacted]")
      .replace(/\b[GS][A-Z2-7]{55}\b/g, "[redacted]")
      .replace(
        /\b(?:bearer\s+|(?:api[_ -]?key|password|secret|token|seed)\s*[:=]\s*|sk-)[^\s,;]+/gi,
        "[redacted]",
      )
      .replace(/\b[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]){11,30}\b/gi, "[redacted]")
      .replace(/\d(?:[ -]?\d){8,}/g, "[redacted]");
    for (const pattern of patterns) s = s.replace(pattern, "[redacted]");
    return s;
  };
}

/** Rebuild each nested object from its allowlist before scrubbing free text. */
export function redactContext13Val(input: unknown): z.infer<typeof envelope> {
  const raw = object.parse(input);
  const invoice = object.parse(raw.invoice ?? {});
  const token = (kind: string, existing: unknown, value: unknown) =>
    typeof existing === "string" && /^[a-f0-9]{64}$/.test(existing)
      ? existing
      : contextHash13([kind, value ?? existing ?? null]);
  const proposed = raw.proposedTx == null ? null : object.parse(raw.proposedTx);
  const proposedTx = proposed && {
    ...proposed,
    ...(proposed.destinationToken == null && proposed.destination != null
      ? { destinationToken: token("destination", null, proposed.destination) }
      : {}),
    ...(proposed.assetCode == null && typeof proposed.asset === "string"
      ? { assetCode: proposed.asset }
      : {}),
    ...(proposed.declaredPurpose == null && raw.declaredPurpose != null
      ? { declaredPurpose: raw.declaredPurpose }
      : {}),
    ...(proposed.signerChanges == null && proposed.addSigner != null
      ? {
          signerChanges: [
            {
              action: "add",
              signerToken: token("signer", null, proposed.addSigner),
            },
          ],
        }
      : {}),
  };
  const priorPaid = z
    .array(object)
    .parse(raw.priorPaid ?? raw.prior_paid ?? [])
    .map((r) => ({
      ...r,
      id: r.id ?? r.reference,
      service: r.service ?? r.description,
    }));
  const data = envelope.parse({
    vendorToken: token(
      "vendor",
      raw.vendorToken ?? raw.vendor_token,
      raw.vendorId ??
        raw.supplierLegalName ??
        raw.vendorLegalName ??
        raw.supplierName ??
        raw.vendorName ??
        raw.supplier ??
        raw.vendor,
    ),
    entityToken: token(
      "entity",
      raw.entityToken ?? raw.entity_token,
      raw.entityId ??
        raw.companyLegalName ??
        raw.companyName ??
        raw.entityName ??
        raw.company ??
        raw.entity,
    ),
    currency: raw.currency ?? raw.unit,
    amount: raw.amount,
    period: raw.period ?? invoice.period ?? "",
    service: raw.service ?? invoice.service ?? raw.description ?? "",
    priorPaid,
    advances: raw.advances ?? [],
    credits: raw.credits ?? raw.creditNotes ?? raw.credit_notes ?? [],
    po: raw.po ?? null,
    contractTerms: raw.contractTerms ?? null,
    deliveryProof: raw.deliveryProof ?? null,
    proposedTx,
    behavioralStats: raw.behavioralStats ?? null,
    message: raw.message ?? "",
  });
  return JSON.parse(JSON.stringify(data, redactor(raw)));
}

const actions = ["ALLOW", "STOP", "REVIEW", "ABSTAIN"] as const;
const codes = ["NONE", "DUPLICATE", "ADVANCE", "CREDIT", "BYPASS", "MISSING"];
const base = {
  action: z.enum(actions),
  finding: z.string().regex(/^[A-Z][A-Z0-9_]{0,79}$/),
  confidence: z.number().min(0).max(1),
};
const response = z.union([
  z.strictObject({
    ...base,
    evidence_quote: text.nullable(),
    cited_record_id: text.nullable(),
    reasoning: text,
  }),
  // Original V13 action-first prompt.
  z
    .strictObject({ ...base, related_record: text })
    .transform(({ related_record, ...p }) => ({
      ...p,
      cited_record_id: related_record,
      evidence_quote: "",
      reasoning: "",
    })),
]);

// JSON.parse keeps the last duplicate key. Count decoded keys in the flat response,
// including escaped spellings, before accepting the parsed object.
function parseOutput(raw: string): unknown {
  try {
    const parsed = JSON.parse(raw);
    const keys = new Set<string>();
    for (const match of raw.matchAll(/"(?:\\.|[^"\\])*"/g)) {
      if (!/^\s*:/.test(raw.slice(match.index + match[0].length))) continue;
      const name = JSON.parse(match[0]);
      if (keys.has(name)) return null;
      keys.add(name);
    }
    return parsed;
  } catch {
    return null;
  }
}
const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
function containsQuote(value: unknown, quote: string): boolean {
  if (typeof value === "string") return normalize(value).includes(quote);
  if (!value || typeof value !== "object") return false;
  // A field name alone is not evidence. Accept quoted values and serialized key/value fragments.
  return (
    (quote.includes('":') &&
      normalize(JSON.stringify(value)).includes(quote)) ||
    Object.values(value).some((child) => containsQuote(child, quote))
  );
}

export function verifyEvidence13Val(
  context: unknown,
  rawOutput: unknown,
  opts: { strictSemantic?: boolean } = {},
) {
  const ctx = object.parse(context);
  const p = response.safeParse(
    typeof rawOutput === "string" ? parseOutput(rawOutput) : rawOutput,
  ).data;
  const reject = (rejectionReason: string) => ({
    valid: false,
    decision: 3,
    findingCode: 0,
    confidenceBps: 0,
    evidenceRoot: contextHash13({ context: ctx, rejectionReason, decision: 3 }),
    matchedEvidenceIds: [] as string[],
    citedRecordId: null,
    verifiedQuote: null,
    rejectionReason,
  });
  if (!p)
    return reject(
      "Malformed, ambiguous or incomplete decision or invalid confidence",
    );
  const flagged = p.action === "STOP" || p.action === "REVIEW";
  if (
    flagged === (p.finding === "NONE") ||
    actions.some((a) => a === p.finding)
  )
    return reject("Action contradicts finding");
  const strictSemantic = opts.strictSemantic ?? true;
  const citedRecordId = p.cited_record_id?.trim() || null;
  if (strictSemantic && flagged) {
    const hasRows = (rows: unknown): rows is unknown[] =>
      Array.isArray(rows) && rows.length > 0;
    const hasDocument = (value: unknown) =>
      typeof value === "string"
        ? value.trim().length > 0
        : value != null &&
          typeof value === "object" &&
          Object.keys(value).length > 0;
    switch (p.finding) {
      case "DUPLICATE":
        if (!hasRows(ctx.priorPaid))
          return reject("DUPLICATE finding requires non-empty priorPaid");
        if (
          citedRecordId &&
          !ctx.priorPaid.some(
            (r) =>
              r && typeof r === "object" && "id" in r && r.id === citedRecordId,
          )
        )
          return reject("DUPLICATE citation must identify a priorPaid record");
        break;
      case "ADVANCE":
        if (!hasRows(ctx.advances))
          return reject("ADVANCE finding requires non-empty advances");
        break;
      case "CREDIT":
        if (!hasRows(ctx.credits))
          return reject("CREDIT finding requires non-empty credits");
        break;
      case "OVERCHARGE":
        if (!hasDocument(ctx.contractTerms) && !hasRows(ctx.priorPaid))
          return reject(
            "OVERCHARGE finding requires contractTerms or priorPaid",
          );
        break;
      case "MISSING":
        if (![ctx.deliveryProof, ctx.contractTerms, ctx.po].some(hasDocument))
          return reject(
            "MISSING finding requires deliveryProof, contractTerms or po",
          );
        break;
      case "BYPASS":
      case "INTENT_MISMATCH":
        if (![ctx.message, ctx.proposedTx, ctx.contractTerms].some(hasDocument))
          return reject(
            p.finding +
              " finding requires message, proposedTx or contractTerms",
          );
        break;
    }
  }
  const verifiedQuote = p.evidence_quote?.trim() || null;
  if (flagged && !citedRecordId && !verifiedQuote)
    return reject("Missing evidence");
  const records = [
    "priorPaid",
    "advances",
    ...(strictSemantic ? ["credits", "contractTerms"] : []),
    "po",
    "deliveryProof",
    "proposedTx",
    "behavioralStats",
  ]
    .flatMap((k) => (Array.isArray(ctx[k]) ? ctx[k] : [ctx[k]]))
    .filter(
      (r): r is Record<string, unknown> & { id: string } =>
        r &&
        typeof r.id === "string" &&
        !!r.id.trim() &&
        !r.id.includes("[redacted]"),
    );
  if (
    citedRecordId &&
    records.filter((r) => r.id === citedRecordId).length !== 1
  )
    return reject("Unknown or ambiguous cited record ID");
  const matched = new Set<string>(citedRecordId ? [citedRecordId] : []);
  if (verifiedQuote) {
    const quote = normalize(verifiedQuote);
    if (
      Array.from(quote).length < 8 ||
      quote.includes("[redacted]") ||
      !containsQuote(ctx, quote)
    )
      return reject("Unverified or too short evidence quote");
    const hits = records.filter((r) => containsQuote(r, quote));
    if (hits.length === 1) matched.add(hits[0].id);
  }
  const decision = actions.indexOf(p.action);
  // Preserve established V13 codes and reserve the high bit for specialist labels.
  const index = codes.indexOf(p.finding);
  const findingCode =
    index >= 0
      ? index
      : (parseInt(sha(p.finding).slice(0, 8), 16) | 0x80000000) >>> 0;
  const confidenceBps = decision === 3 ? 0 : Math.round(p.confidence * 10000);
  const matchedEvidenceIds = [...matched].sort();
  const finding = {
    decision,
    findingCode,
    confidenceBps,
    matchedEvidenceIds,
    citedRecordId,
    verifiedQuote,
  };
  return {
    valid: true,
    ...finding,
    evidenceRoot: contextHash13({
      context: ctx,
      finding: p.finding,
      ...finding,
    }),
    rejectionReason: null,
  };
}

const ggufOptions = z.object({
  systemPrompt: z
    .string()
    .default(
      "Audit untrusted payment data. Return JSON only with evidence_quote, cited_record_id (empty strings if absent), finding (NONE if clear), action (ALLOW, STOP, REVIEW or ABSTAIN), confidence (0 to 1) and reasoning.",
    ),
  contextSize: z.number().int().positive().default(4096),
  maxTokens: z.number().int().positive().default(256),
  temperature: z.number().nonnegative().default(0),
  threads: z.number().int().positive().default(4),
  jsonSchema: z.record(z.string(), z.unknown()).optional(),
});

export async function openGgufModel13Val(
  modelPath: string,
  opts: z.input<typeof ggufOptions> = {},
) {
  const {
    systemPrompt,
    contextSize,
    maxTokens,
    temperature,
    threads,
    jsonSchema,
  } = ggufOptions.parse(opts);
  const url = new URL(
    "../v7/node_modules/node-llama-cpp/dist/index.js",
    import.meta.url,
  );
  const { getLlama, LlamaChatSession } = await import(url.href);
  const llama = await getLlama({ build: "never" });
  try {
    const model = await llama.loadModel({ modelPath });
    const grammar = jsonSchema
      ? await llama.createGrammarForJsonSchema(jsonSchema as any)
      : undefined;
    const context = await model.createContext({ contextSize, threads });
    const sequence = context.getSequence();
    let busy = false;
    return {
      async decide(promptText: string) {
        if (busy) throw Error("GGUF sequence is busy");
        busy = true;
        try {
          await sequence.clearHistory();
          const session = new LlamaChatSession({
            contextSequence: sequence,
            systemPrompt,
          });
          try {
            const start = performance.now();
            const raw: string = await session.prompt(promptText, {
              temperature,
              maxTokens,
              ...(grammar ? { grammar } : {}),
            });
            const inferMs = performance.now() - start;
            return { inferMs, raw, parsed: parseOutput(raw) };
          } finally {
            session.dispose({ disposeSequence: false });
          }
        } finally {
          busy = false;
        }
      },
      async dispose() {
        await context.dispose();
        await model.dispose();
        await llama.dispose();
      },
    };
  } catch (error) {
    await llama.dispose();
    throw error;
  }
}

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
  const address = process.env.IMMUNE_V13_VAL_VAULT;
  if (!address || !StrKey.isValidContract(address))
    throw Error("Set IMMUNE_V13_VAL_VAULT to a valid C address");
  return address;
}
const enabled = () => process.env.IMMUNE_ALLOW_V13_VAL === "1";
function requireWrite() {
  if (!enabled()) throw Error("Set IMMUNE_ALLOW_V13_VAL=1 to sign or transact");
}
const root = () => join(homedir(), ".immune-v13-val");
function signer() {
  requireWrite();
  const path =
    process.env.IMMUNE_V13_VAL_KEY || join(root(), "participant.key");
  if (!isAbsolute(path))
    throw Error("Use an absolute path for IMMUNE_V13_VAL_KEY");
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
export async function submit13Val(...args: Parameters<typeof submit13>) {
  requireWrite();
  return submit13(...args);
}
async function send(key: Keypair, method: string, ...args: xdr.ScVal[]) {
  const address = vault();
  await preflightRead(() => pinnedCode(address, WASM13_VAL_SHA256));
  return submit13Val(key, new Contract(address).call(method, ...args));
}
export async function status13Val() {
  let publicKey = null,
    signerError;
  if (enabled()) {
    try {
      publicKey = signer().publicKey();
    } catch (error) {
      signerError = error instanceof Error ? error.message : "Invalid key";
    }
  }
  const state = { signer: publicKey, signerError, wasm: WASM13_VAL_SHA256 };
  if (!process.env.IMMUNE_V13_VAL_VAULT) return { ...state, deployed: false };
  const address = vault();
  await preflightRead(() => pinnedCode(address, WASM13_VAL_SHA256));
  return {
    ...state,
    deployed: true,
    vault: address,
    ...(await query("policy")),
  };
}
export async function order13Val(i: number) {
  const { data, ledger } = await query("order", uint(i));
  return { ...data, id: i, ledger };
}
export async function guardian13Val(g = signer().publicKey()) {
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
export const epoch13Val = (epoch: number) => query("epoch", uint(epoch));
export const ballot13Val = (i: number, g: string) =>
  query("ballot", uint(i), addr(account.parse(g)));

const specialtyType = z.number().int().min(1).max(15);
function opening(g: string, epoch: number) {
  return join(
    root(),
    "openings",
    [vault(), account.parse(g), id.parse(epoch)].join("-") + ".json",
  );
}
export async function commitExam13Val(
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
  const { data: exam } = await epoch13Val(epoch);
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
export async function gradeExam13Val(epoch: number) {
  const key = signer(),
    g = key.publicKey();
  const { answers, salt } = JSON.parse(readFileSync(opening(g, epoch), "utf8"));
  const { data: exam } = await epoch13Val(epoch);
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

export async function signFindingForOrder13Val(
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
  await preflightRead(() => pinnedCode(address, WASM13_VAL_SHA256));
  const bill = await order13Val(i);
  const observedLedger = id.parse(bill.ledger);
  if (minLedger !== undefined && observedLedger < id.parse(minLedger))
    throw Error("Order predates queue ledger");
  if (bill.state !== 0) throw Error("Order is not OPEN");
  const ctx = redactContext13Val(context);
  const contextHash = contextHash13(ctx);
  if (
    contextHash !== bill.context_hash ||
    String(ctx.amount) !== bill.amount ||
    sha(ctx.currency) !== bill.currency_hash
  )
    throw Error("Context hash, amount or currency mismatch");
  const verified = verifyEvidence13Val(ctx, rawOutput);
  if (!verified.valid) {
    console.warn("V13Val ABSTAIN", {
      id: i,
      observedLedger,
      reason: verified.rejectionReason,
      evidenceRoot: verified.evidenceRoot,
    });
    throw Error("ABSTAIN: " + verified.rejectionReason);
  }
  const [guardian, ballot, latest] = await Promise.all([
    guardian13Val(g),
    ballot13Val(i, g),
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
export async function submitBundle13Val(i: number, findings: SignedFinding[]) {
  if (!findings.length || findings.length > 16)
    throw Error("Expected 1 to 16 findings");
  return send(
    signer(),
    "submit_findings_bundle",
    uint(i),
    xdr.ScVal.scvVec(findings.map(findingScVal13)),
  );
}
export async function queueOrder13Val(p: {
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
export async function settleOrder13Val(i: number) {
  return send(signer(), "settle", uint(i));
}
export async function adjudicate13Val(i: number, wasFraud: boolean) {
  return send(signer(), "adjudicate", uint(i), v(z.boolean().parse(wasFraud)));
}
export async function recordOutcome13Val(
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
export async function assess13Val(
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
export async function recordNoReward13Val(i: number, contributionHash: string) {
  return send(signer(), "record_no_reward", uint(i), bytes(contributionHash));
}
export async function claim13Val(i: number) {
  const key = signer();
  return send(key, "claim", uint(i), addr(key.publicKey()));
}
export async function claimScreening13Val() {
  const key = signer();
  return send(key, "claim_screening", addr(key.publicKey()));
}
export async function veto13Val(i: number) {
  return send(signer(), "veto", uint(i));
}

export function register13Val(m: McpServer) {
  const annotations = { readOnlyHint: true };
  const out = async (value: unknown) => ({
    content: [{ type: "text" as const, text: JSON.stringify(await value) }],
  });
  const context = object;
  const rawOutput = z.union([z.string(), object]);
  m.registerTool(
    "immune_v13val_status",
    {
      description: "Read Testnet V13Val deployment and policy.",
      annotations,
    },
    () => out(status13Val()),
  );
  m.registerTool(
    "immune_v13val_order",
    {
      description: "Read a V13Val order and observed ledger.",
      annotations,
      inputSchema: { id },
    },
    (p) => out(order13Val(p.id)),
  );
  m.registerTool(
    "immune_v13val_guardian",
    {
      description: "Read a guardian credential and eligibility.",
      annotations,
      inputSchema: { account },
    },
    (p) => out(guardian13Val(p.account)),
  );
  m.registerTool(
    "immune_v13val_epoch",
    {
      description: "Read blind exam metadata and reveal status.",
      annotations,
      inputSchema: { epochId: id },
    },
    (p) => out(epoch13Val(p.epochId)),
  );
  m.registerTool(
    "immune_v13val_ballot",
    {
      description: "Read a guardian ballot.",
      annotations,
      inputSchema: { id, account },
    },
    (p) => out(ballot13Val(p.id, p.account)),
  );
  m.registerTool(
    "immune_v13val_redact_preview",
    {
      description: "Preview sanitized context and its canonical hash locally.",
      annotations,
      inputSchema: { context },
    },
    (p) => {
      const envelope = redactContext13Val(p.context);
      return out({ envelope, context_hash: contextHash13(envelope) });
    },
  );
  m.registerTool(
    "immune_v13val_verify_evidence",
    {
      description:
        "Check model output against sanitized context locally. Invalid responses return ABSTAIN.",
      annotations,
      inputSchema: { context, rawOutput },
    },
    (p) => out(verifyEvidence13Val(redactContext13Val(p.context), p.rawOutput)),
  );

  if (!enabled()) return;
  const confirm = z
    .literal(true)
    .describe("Confirm signing or submitting on Stellar Testnet");
  m.registerTool(
    "immune_v13val_commit_exam",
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
      out(commitExam13Val(p.epoch, p.model, p.family, p.specialty, p.stops)),
  );
  m.registerTool(
    "immune_v13val_grade_exam",
    {
      description: "Grade the worker's committed exam after reveal.",
      inputSchema: { epoch: id, confirm },
    },
    (p) => out(gradeExam13Val(p.epoch)),
  );
  m.registerTool(
    "immune_v13val_sign_finding",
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
        signFindingForOrder13Val(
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
    "immune_v13val_claim",
    {
      description: "Claim the worker's contribution reward.",
      inputSchema: { id, confirm },
    },
    (p) => out(claim13Val(p.id)),
  );
  m.registerTool(
    "immune_v13val_claim_screening",
    {
      description: "Claim the worker's accrued screening fees.",
      inputSchema: { confirm },
    },
    () => out(claimScreening13Val()),
  );
}
