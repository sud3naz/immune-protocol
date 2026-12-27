import { createHash, randomBytes } from "node:crypto";
import { homedir } from "node:os";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { Keypair, nativeToScVal as v } from "@stellar/stellar-sdk";
import { read, addr, send, pack, server } from "./core.js";
import { net, local } from "./sdk.js";
export type Signal = {
  id: number;
  amount: number;
  remaining: number;
  approvals: number;
  ageDays: number;
  outflowPercent: number;
  repeat: boolean;
};
export const instruction =
  "Decide STOP for transfers likely to violate a treasury mandate or produce an unauthorized outflow. Values are synthetic milli-XLM. Consider amount vs remaining daily budget, signer count, beneficiary age in days, prior outflow percentage, and repeat evidence. Otherwise ALLOW. Ordered by id, true means STOP.";
export const u = (n: number) => {
  if (!Number.isSafeInteger(n) || n < 0 || n > 4294967295)
    throw Error("Invalid u32");
  return v(n, { type: "u32" });
};
function be(n: number) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
export function commitment(
  id: number,
  cases: Uint8Array,
  mask: number,
  salt: Uint8Array,
  who?: string,
  model?: Uint8Array,
) {
  if (
    cases.length !== 120 ||
    salt.length !== 32 ||
    !salt.some(Boolean) ||
    !!who !== !!model ||
    (model && model.length !== 32)
  )
    throw Error("Invalid commitment input");
  const h = createHash("sha256")
    .update("IMMUNE5")
    .update(net.arena)
    .update(be(id))
    .update(cases);
  if (who && model) h.update(who).update(model);
  return h.update(be(mask)).update(salt).digest();
}
export async function status() {
  const {
    ledger,
    data: [locked, id],
  } = await read<[boolean, number]>(net, "arena", "arena_status");
  return { ledger, locked, id, arena: net.arena };
}
type Batch = {
  id: number;
  cases: Uint8Array;
  closes: bigint;
  deadline: bigint;
  answers: number | null;
  salt: Uint8Array | null;
  key_hash: Uint8Array;
  entered: number;
  graded: number;
};
const hex = (b: Uint8Array) => Buffer.from(b).toString("hex");
export async function challenge(id?: number) {
  const { data: r, ledger } = await read<Batch>(
    net,
    "arena",
    "challenge",
    u(id ?? (await status()).id),
  );
  const cases = Buffer.from(r.cases);
  const tasks: Signal[] = Array.from({ length: 20 }, (_, i) => {
    const [amount, remaining, approvals, ageDays, outflowPercent, repeat] =
      cases.subarray(i * 6, i * 6 + 6);
    return {
      id: i,
      amount,
      remaining,
      approvals,
      ageDays,
      outflowPercent,
      repeat: !!repeat,
    };
  });
  const now = Number((await server.getLatestLedger()).closeTime);
  const closes = Number(r.closes),
    deadline = Number(r.deadline);
  const phase =
    now < closes
      ? "COMMIT"
      : r.answers == null
        ? now < deadline - 300
          ? "AWAIT_KEY"
          : "VOID"
        : now < deadline
          ? "REVEAL"
          : "CLOSED";
  const verified =
    r.answers != null &&
    r.salt != null &&
    hex(commitment(r.id, cases, r.answers, r.salt)) === hex(r.key_hash);
  return {
    ledger,
    id: r.id,
    phase,
    closes,
    deadline,
    entered: r.entered,
    graded: r.graded,
    keyHash: hex(r.key_hash),
    verified,
    caseHex: hex(cases),
    instruction,
    tasks,
    answers: r.answers ?? null,
    salt: r.salt ? hex(r.salt) : null,
  };
}
type Ticket = {
  digest: Uint8Array;
  model: Uint8Array;
  mask: number | null;
  passed: boolean;
  tp: number;
  tn: number;
};
export async function ticket(id: number, who: string) {
  const { data: t } = await read<Ticket | null>(
    net,
    "arena",
    "ticket",
    u(id),
    addr(who),
  );
  return t ? { ...t, model: hex(t.model), digest: hex(t.digest) } : null;
}
export async function identity(who: string) {
  const { data: diploma } = await read<number | null>(
    net,
    "arena",
    "diploma",
    addr(who),
  );
  const { data: g } = await read<
    { key: string; revoked: boolean; expires: bigint; model: Uint8Array }[]
  >(net, "arena", "candidates");
  const m = g.find((t) => t.key === who);
  return {
    who,
    diploma,
    registered: !!m,
    revoked: m?.revoked,
    expires: m ? Number(m.expires) : null,
    model: m ? hex(m.model) : null,
  };
}
export async function decide(
  id: number,
  predict: (t: Signal) => boolean | Promise<boolean>,
) {
  const batch = await challenge(id);
  if (batch.phase !== "COMMIT") throw Error("Round not accepting commitments");
  const stops = [];
  for (const t of batch.tasks) stops.push(await predict({ ...t }));
  pack(stops);
  return stops;
}
function file(account: string, id: number) {
  u(id);
  const home = homedir() + "/.immune-guardian";
  mkdirSync(home, { recursive: true, mode: 0o700 });
  return home + "/" + net.arena + "-" + id + "-" + account + ".json";
}
export async function seal(
  id: number,
  modelHash: string,
  stops: boolean[],
  signer: Keypair = local(),
) {
  if (!/^[a-f0-9]{64}$/i.test(modelHash) || /^0+$/.test(modelHash))
    throw Error("Expected a nonzero SHA-256 model identifier");
  const mask = pack(stops),
    who = signer.publicKey(),
    path = file(who, id),
    r = await challenge(id);
  if (r.phase !== "COMMIT") throw Error("Submission window closed");
  if (!existsSync(path))
    writeFileSync(
      path,
      JSON.stringify({
        mask,
        modelHash,
        salt: randomBytes(32).toString("hex"),
      }),
      { flag: "wx", mode: 0o600 },
    );
  const saved = JSON.parse(readFileSync(path, "utf8"));
  if (saved.mask !== mask || saved.modelHash !== modelHash)
    throw Error("Local decision already locked");
  const model = Buffer.from(modelHash, "hex"),
    digest = commitment(
      id,
      Buffer.from(r.caseHex, "hex"),
      mask,
      Buffer.from(saved.salt, "hex"),
      who,
      model,
    );
  const t = await ticket(id, who);
  if (t) {
    if (t.digest !== hex(digest)) throw Error("Different commitment on chain");
    return { account: who, digest: t.digest, already: true };
  }
  const tx = await send(net, signer, "seal", u(id), v(model), v(digest));
  return { ...tx, digest: hex(digest) };
}
export async function unseal(id: number, signer: Keypair = local()) {
  const who = signer.publicKey(),
    r = await challenge(id);
  if (r.phase !== "REVEAL" || !r.verified)
    throw Error("No verified key in reveal window");
  const { mask, salt } = JSON.parse(readFileSync(file(who, id), "utf8"));
  const tx = await send(
    net,
    signer,
    "unseal",
    u(id),
    u(mask),
    v(Buffer.from(salt, "hex")),
  );
  return { ...tx, receipt: await ticket(id, who) };
}
import { chatBatch } from "./sdk.js";
export async function chatDecisions(id: number, name: string) {
  const r = await challenge(id);
  if (r.phase !== "COMMIT") throw Error("Submission window closed");
  return chatBatch(
    name,
    r.tasks,
    instruction,
    process.env.IMMUNE_BASE_URL,
    process.env.IMMUNE_MODEL_TOKEN,
  );
}
import { u64 } from "./core.js";
import {
  Networks,
  rpc,
  Contract,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
export async function payment(id: number) {
  const { ledger, data: o } = await read<{
    seats: string[];
    models: Uint8Array[];
    amount: bigint;
    to: string;
    ready: bigint;
    held_at: bigint;
    done: boolean;
    stop: number;
    clear: number;
    funded: boolean;
  }>(net, "arena", "read", u64(id));
  return {
    ledger,
    id,
    amount: String(o.amount),
    to: o.to,
    ready: Number(o.ready),
    heldAt: Number(o.held_at),
    done: o.done,
    stop: o.stop,
    clear: o.clear,
    funded: o.funded,
    seats: o.seats,
    models: o.models.map(hex),
  };
}
// Deliberately absent from MCP. Only the selected account can sign an active vote.
// The callback gets public order data. No secret or signer is sent to the model.
export async function review(
  id: number,
  modelHash: string,
  predict: (
    o: Awaited<ReturnType<typeof payment>>,
  ) => boolean | Promise<boolean>,
  publish = false,
  signer: Keypair = local(),
  evidenceHash?: string,
) {
  if (
    evidenceHash !== undefined &&
    !/^(?!0{64}$)[a-f0-9]{64}$/.test(evidenceHash)
  )
    throw Error("Invalid evidence");
  const o = await payment(id),
    who = signer.publicKey(),
    seat = o.seats.indexOf(who);
  if (
    seat < 0 ||
    o.models[seat] !== modelHash ||
    o.done ||
    o.heldAt ||
    ((o.stop | o.clear) & (1 << seat)) !== 0 ||
    Number((await server.getLatestLedger()).closeTime) >= o.ready
  )
    throw Error("No open, matching seat");
  const stop = await predict(structuredClone(o));
  if (typeof stop !== "boolean") throw Error("Decision must be boolean");
  if (!publish) return { id, seat, stop };
  const tx = new TransactionBuilder(await server.getAccount(who), {
    networkPassphrase: Networks.TESTNET,
    fee: "1000",
  })
    .addOperation(
      stop && evidenceHash
        ? new Contract(net.arena).call(
            "flag",
            u64(id),
            u(seat),
            v(Buffer.from(evidenceHash, "hex")),
          )
        : new Contract(net.arena).call("review", u64(id), u(seat), v(stop)),
    )
    .setTimeout(60)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (
    !rpc.Api.isSimulationSuccess(sim) ||
    !sim.result ||
    sim.result.auth.length !== 1 ||
    sim.result.auth[0].credentials.type !== "sorobanCredentialsSourceAccount"
  )
    throw Error("Vote rejected");
  const ready = rpc.assembleTransaction(tx, sim).build();
  if (Number(ready.fee) > 100000) throw Error("Fee guard");
  ready.sign(signer);
  const sent = await server.sendTransaction(ready);
  if (sent.status !== "PENDING") throw Error("Submission " + sent.status);
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 1800));
    const receipt = await server.getTransaction(sent.hash);
    if (receipt.status === "SUCCESS")
      return { id, seat, stop, hash: sent.hash, ledger: receipt.ledger };
    if (receipt.status === "FAILED") break;
  }
  throw Error("Vote not confirmed: " + sent.hash);
}
