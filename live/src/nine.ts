import {
  wasm10,
  rolling,
  behavior,
  historyLive,
  type History,
} from "./mandate.js";
import { bytes } from "./seven.js";
import { nativeToScVal as v, Keypair } from "@stellar/stellar-sdk";
import {
  loadSeats,
  verifyStatements,
  type Manifest,
  type Evidence,
} from "./seven.js";
import { type Net, addr, read, u64, server } from "./core.js";
import {
  type Book,
  type Bill,
  type Claim,
  reconcile,
  confirm,
} from "./books.js";
import { hex, digest } from "./replay.js";
export type Config9 = Manifest & { books: string[] };
export const seats8 = [
  [0, 1],
  [1, 2],
  [1, 2],
  [0, 2],
  [0, 1],
];
export const pairs8 = (seat: number) => seats8[seat];
export function evaluate(w: Uint8Array, amount: bigint, duplicate: boolean) {
  if (w.length !== 6 || !w[5]) throw Error("Invalid model");
  const score = (amount > 500000n ? w[0] : 0) + (duplicate ? w[3] : 0);
  return { score, threshold: w[5], veto: score >= w[5] };
}
export async function load9(
  n: Net,
  c: Config9,
  id: number,
  entry: Book,
  history: History,
  priorHash?: string,
  live = false,
) {
  if (
    (await server.getNetwork()).passphrase !==
    "Test SDF Network ; September 2015"
  )
    throw Error("Not Testnet");
  const v10 = c.wasm === wasm10;
  const x = await loadSeats(n, c, id, v10 ? 10 : 9);
  const g = x.g as typeof x.g & { books: Uint8Array[] };
  const k = v(new TextEncoder().encode(x.memo));
  const [b, paid, cancelled, policy] = await Promise.all([
    x.query<Bill>("invoice", k),
    x.query<Claim | null>("paid", k),
    x.query<boolean>("cancelled", k),
    x.query<{ asset: string }>("policy"),
  ]);
  if (
    c.tee ||
    g.books.length !== 2 ||
    g.books.some(
      (pk, i) =>
        hex(pk) !== hex(Keypair.fromPublicKey(c.books[i]).rawPublicKey()),
    ) ||
    policy.asset !== n.asset ||
    b.to !== x.o.to ||
    b.amount !== x.o.amount ||
    b.until < x.o.expires
  )
    throw Error("Policy mismatch");
  await reconcile(c, entry, b, n.asset, x.memo);
  if (!x.context || !x.identity) throw Error("No mandate");
  const [plan, assessment] = x.context;
  await historyLive(n, plan, history);
  const [consents, active, total] = await Promise.all([
    x.query<Uint8Array[]>("consent"),
    x.query<boolean>("active"),
    x.query<bigint>("spent"),
  ]);
  if (
    consents.length !== 3 ||
    consents.some(
      (sig, i) =>
        !Keypair.fromPublicKey(c.witnesses[i]).verify(bytes(x.identity!), sig),
    ) ||
    plan.until < x.o.expires ||
    assessment.spent > total
  )
    throw Error("Enrollment mismatch");
  const result9 = rolling(
    plan,
    x.inputs ?? plan.samples,
    b.to,
    b.amount,
    assessment.spent,
  );
  const current = x.inputs ? await x.query<bigint[]>("window") : plan.samples;
  const updated = rolling(plan, current, b.to, b.amount, total);
  if (
    Object.entries(result9).some(
      ([key, value]) => assessment[key as keyof typeof result9] !== value,
    )
  )
    throw Error("Risk disagreement");
  const risk = {
    median: String(result9.median),
    mad: String(result9.mad),
    high: result9.high,
    changed: result9.changed,
    budget: result9.budget,
    spent: String(assessment.spent),
  };
  const hold = risk.high || risk.changed || risk.budget;
  if (
    live &&
    (!active || (!hold && (updated.budget || updated.high || updated.changed)))
  )
    throw Error("Mandate inactive or exhausted");
  const prior = x.prior;
  if (prior) {
    if (
      prior.order >= BigInt(id) ||
      paid?.order !== prior.order ||
      paid.ledger !== prior.ledger ||
      !priorHash
    )
      throw Error("Missing previous settlement");
    const [old, ref] = await Promise.all([
      x.query<typeof x.o>("read", u64(Number(prior.order))),
      x.query<Uint8Array>("memo", u64(Number(prior.order))),
    ]);
    if (
      !old.done ||
      old.amount !== b.amount ||
      old.to !== b.to ||
      new TextDecoder().decode(ref) !== x.memo
    )
      throw Error("Wrong invoice");
    await confirm(priorHash, prior, c.vault, entry);
  }
  if (
    live &&
    (cancelled ||
      (!prior && paid) ||
      BigInt((await server.getLatestLedger()).closeTime) >= x.o.ready)
  )
    throw Error("Order no longer open");
  async function seat8(seat: number) {
    const info = await x.seatInfo(seat);
    const w = (
      await read<Uint8Array>(
        n,
        "proof",
        "weights",
        v(info.first, { type: "u32" }),
        addr(info.who),
      )
    ).data;
    if (
      (await digest(new TextEncoder().encode("IMMUNE-LINEAR-1"), w)) !==
      info.model
    )
      throw Error("Weight mismatch");
    const result = evaluate(w, b.amount, !!prior);
    const checks = {
      ...(x.inputs ? { samples: x.inputs.map(String) } : {}),
      mandate: x.identity,
      risk,
      ref: x.memo,
      previous: prior ? priorHash : null,
      model: info.model,
      ...result,
    };
    return { ...info, checks, required: hold || !!prior || result.veto };
  }
  return { ...x, risk, hold, seat8, b, paid, cancelled };
}
export async function check9(
  c: Config9,
  x: Awaited<ReturnType<typeof load9>>,
  seat: number,
  pair: Evidence[],
  stop: boolean,
  chain = false,
) {
  const info = await x.seat8(seat);
  if (
    pair.length !== 2 ||
    pair.some(
      (p, j) =>
        (p as Evidence & { seat: number }).seat !== seat ||
        p.index !== pairs8(seat)[j] ||
        JSON.stringify(p.record.checks) !== JSON.stringify(info.checks),
    )
  )
    throw Error("Operator or calculation mismatch");
  const stamps = chain
    ? await x.query<
        { index: number; report: Uint8Array; signature: Uint8Array }[]
      >("evidence", u64(x.id), v(seat, { type: "u32" }))
    : undefined;
  if (chain && !stamps) throw Error("Missing stamps");
  return verifyStatements(
    c,
    await info.subject(stop),
    stop,
    x.o.amount,
    pair,
    stamps,
    info.required,
  );
}
export async function audit9(
  n: Net,
  c: Config9,
  entry: Book,
  history: History,
  id: number,
  receipts: Record<string, string>,
  pairs: Record<number, Evidence[]>,
) {
  const hash = receipts[(c.wasm === wasm10 ? "v10-" : "v9-") + id + "-settle"];
  const x = await load9(n, c, id, entry, history);
  if (x.cancelled || x.prior) throw Error("Missing payment record");
  if (x.o.done) {
    if (x.hold || !x.paid || x.paid.order !== BigInt(id) || x.prior)
      throw Error("Wrong settlement");
    await confirm(hash, x.paid, c.vault, entry);
  } else {
    if (x.paid || !x.hold || !x.o.attempted_at) throw Error("Missing hold");
    await confirm(
      hash,
      { order: BigInt(id), ledger: x.o.ledger },
      c.vault,
      entry,
      false,
    );
  }
  const rows = await Promise.all(
    x.o.seats.map(async (_, seat) => {
      const bit = 1 << seat;
      if (!((x.o.stop | x.o.clear) & bit)) return null;
      const stop = !!(x.o.stop & bit);
      await check9(c, x, seat, pairs[seat], stop, true);
      return {
        seat,
        stop,
        keys: pairs8(seat),
        score: (pairs[seat][0].record.checks as { score: number }).score,
        llm: pairs[seat].map((p) => p.record.run.output),
      };
    }),
  );
  const votes = rows.filter((v) => v !== null);
  if (
    votes.length < 3 ||
    new Set(votes.flatMap((v) => v.keys)).size !== 3 ||
    !votes.some((v) => v.seat >= 3) ||
    !votes.some((v) => v.seat < 3) ||
    votes.some((v) => v.stop === x.o.done)
  )
    throw Error("Missing consensus");
  return {
    id,
    ref: x.memo,
    hash,
    amount: String(x.o.amount),
    to: x.o.to,
    risk: x.risk,
    ...(x.inputs ? { samples: x.inputs.map(String) } : {}),
    mandate: x.identity,
    paid: x.o.done,
    previous: null,
    ledger: x.o.done ? x.paid!.ledger : x.o.ledger,
    votes,
  };
}
