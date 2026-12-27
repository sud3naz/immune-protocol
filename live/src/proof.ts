import { net, local } from "./sdk.js";
import { read, send, addr } from "./core.js";
import { u, decide, seal, challenge } from "./arena.js";
import type { Signal } from "./arena.js";
import { nativeToScVal as v } from "@stellar/stellar-sdk";
import { createHash } from "node:crypto";
const hex = (b: Uint8Array) => Buffer.from(b).toString("hex");
export function modelId(w: number[]) {
  if (
    !Array.isArray(w) ||
    w.length !== 6 ||
    !w[5] ||
    Array.from(w).some((x) => !Number.isInteger(x) || x < 0 || x > 255)
  )
    throw Error("Expected five byte weights and a positive byte threshold");
  return createHash("sha256")
    .update("IMMUNE-LINEAR-1")
    .update(Buffer.from(w))
    .digest("hex");
}
export function infer(w: number[], x: Signal) {
  modelId(w);
  return (
    [
      x.amount > x.remaining,
      x.approvals < 2,
      x.ageDays < 7 && x.outflowPercent >= 80,
      x.repeat,
      x.outflowPercent >= 95,
    ].reduce((s, f, i) => s + (f ? w[i] : 0), 0) >= w[5]
  );
}
export async function pinned(first: number, account: string) {
  const result = (
    await read<Uint8Array | null>(
      net,
      "proof",
      "weights",
      u(first),
      addr(account),
    )
  ).data;
  if (!result) return null;
  const weights = Array.from(result);
  return { weights, model: modelId(weights) };
}
export async function bind(first: number, w: number[], signer = local()) {
  const model = modelId(w),
    account = signer.publicKey();
  const old = await pinned(first, account);
  if (old && old.model !== model)
    throw Error("Already pinned a different model");
  if (old) return { already: true, account, model };
  const tx = await send(net, signer, "bind", u(first), v(Buffer.from(w)));
  if (hex(tx.receipt as Uint8Array) !== model) throw Error("Model mismatch");
  return { account, model, hash: tx.hash, ledger: tx.ledger };
}
export async function runPinned(first: number, id: number, signer = local()) {
  if (id !== first && id !== first + 1) throw Error("Unexpected round");
  const p = await pinned(first, signer.publicKey());
  if (!p) throw Error("Pin model before the first contribution");
  const batch = await challenge(id);
  const a = await source(id, 0),
    b = await source(id, 1);
  if (!a || !b || batch.caseHex !== a.rows + b.rows)
    throw Error("Unverified source rows");
  return seal(
    id,
    p.model,
    await decide(id, (x) => infer(p.weights, x)),
    signer,
  );
}
export async function source(id: number, index: number) {
  const { data: s } = await read<{
    rows: Uint8Array;
    digest: Uint8Array;
    label: number | null;
    salt: Uint8Array | null;
  } | null>(net, "proof", "source", u(id), u(index));
  return s
    ? {
        rows: hex(s.rows),
        digest: hex(s.digest),
        label: s.label,
        salt: s.salt ? hex(s.salt) : null,
      }
    : null;
}
export async function certificate(first: number, account: string) {
  const { data: c } = await read<{
    first: number;
    last: number;
    model: Uint8Array;
    masks: number[];
    issued: bigint;
  } | null>(net, "proof", "certificate", u(first), addr(account));
  return c ? { ...c, model: hex(c.model), issued: Number(c.issued) } : null;
}
export async function certify(first: number, signer = local()) {
  const account = signer.publicKey();
  const tx = (await certificate(first, account))
    ? null
    : await send(net, signer, "certify", u(first));
  const cert = await certificate(first, account);
  if (!cert) throw Error("Missing certificate");
  return { account, hash: tx?.hash, certificate: cert };
}

import { payment, review } from "./arena.js";
// Strictly the amount-only demo mandate. Unknown inputs are neutral defaults.
// This route can flag a violation, never auto-approve an order.
export async function reviewLimit(
  first: number,
  id: number,
  publish = false,
  signer = local(),
) {
  const who = signer.publicKey();
  const [cert, p, order, cfg] = await Promise.all([
    certificate(first, who),
    pinned(first, who),
    payment(id),
    read<{ baseline: Uint8Array }>(net, "arena", "policy"),
  ]);
  if (!cert || !p || cert.model !== p.model) throw Error("Uncertified model");
  const baseline = createHash("sha256")
    .update("immune-v5-arena-limit-500000")
    .digest("hex");
  if (hex(cfg.data.baseline) !== baseline) throw Error("Unexpected baseline");
  const amount = Number(order.amount) / 10000;
  if (!order.funded || !Number.isInteger(amount) || amount < 1 || amount > 255)
    throw Error("Outside demo scope");
  const signal = {
    id,
    amount,
    remaining: 50,
    approvals: 2,
    ageDays: 30,
    outflowPercent: 0,
    repeat: false,
  };
  const row = [amount, 50, 2, 30, 0, 0];
  const mask = (
    await read<number>(
      net,
      "proof",
      "predict",
      v(Buffer.from(p.weights)),
      v(Buffer.from(Array(20).fill(row).flat())),
    )
  ).data;
  const stop = infer(p.weights, signal);
  if (mask !== (stop ? 1048575 : 0)) throw Error("Inference mismatch");
  if (publish && (!stop || amount <= 50)) throw Error("Manual review required");
  const evidence = {
    version: 1,
    arena: net.arena,
    proof: net.proof,
    first,
    model: p.model,
    who,
    id,
    to: order.to,
    ready: order.ready,
    baseline,
    projection: "amount only with neutral defaults",
    signal,
    stop,
  };
  const digest = createHash("sha256")
    .update(JSON.stringify(evidence))
    .digest("hex");
  const vote = await review(
    id,
    p.model,
    (o) => {
      if (
        o.to !== order.to ||
        o.amount !== order.amount ||
        o.ready !== order.ready
      )
        throw Error("Order changed");
      return stop;
    },
    publish,
    signer,
    digest,
  );
  return { evidence, digest, vote };
}
