import {
  Keypair,
  Networks,
  nativeToScVal as v,
  TransactionBuilder,
  StrKey,
  scValToNative,
} from "@stellar/stellar-sdk";
import { addr, u64, server, preflightRead } from "./core.js";
import { digest, hex } from "./replay.js";
import { bytes } from "./seven.js";
export type Book = {
  supplier: string;
  invoice: string;
  nonce: string;
  to: string;
  amount: string;
  until: number;
  asset: string;
};
const enc = (s: string) => new TextEncoder().encode(s);
export async function journal(vault: string, b: Book) {
  if (
    Object.keys(b).sort().join() !==
      "amount,asset,invoice,nonce,supplier,to,until" ||
    ![b.supplier, b.invoice].every(
      (x) => typeof x === "string" && /^[A-Z0-9-]{1,48}$/.test(x),
    ) ||
    typeof b.nonce !== "string" ||
    !/^[a-f0-9]{64}$/.test(b.nonce) ||
    typeof b.amount !== "string" ||
    !/^[1-9][0-9]{0,15}$/.test(b.amount) ||
    !Number.isSafeInteger(b.until) ||
    b.until < 1 ||
    !StrKey.isValidEd25519PublicKey(b.to)
  )
    throw Error("Invalid journal");
  const ref = await digest(
    enc(JSON.stringify(["INV8", b.supplier, b.invoice, b.nonce])),
  );
  const network = bytes(await digest(enc(Networks.TESTNET)));
  const message = v([
    v("BOOK8", { type: "symbol" }),
    v(network),
    addr(vault),
    addr(b.asset),
    v(enc(ref)),
    addr(b.to),
    v(BigInt(b.amount), { type: "i128" }),
    u64(b.until),
  ]).toXdr();
  return { ref, message };
}
export type Bill = {
  to: string;
  amount: bigint;
  until: bigint;
  signatures: Uint8Array[];
};
export type Claim = { order: bigint; ledger: number };
export async function reconcile(
  c: { books: string[]; vault: string },
  input: Book,
  bill: Bill,
  asset: string,
  reference: string,
) {
  const { ref, message } = await journal(c.vault, input);
  if (
    reference !== ref ||
    input.asset !== asset ||
    input.to !== bill.to ||
    BigInt(input.amount) !== bill.amount ||
    BigInt(input.until) !== bill.until ||
    bill.signatures.length !== 2 ||
    new Set(c.books).size !== 2 ||
    c.books.length !== 2 ||
    c.books.some(
      (k, i) => !Keypair.fromPublicKey(k).verify(message, bill.signatures[i]),
    )
  )
    throw Error("Book mismatch");
  return ref;
}
// Only accept a single direct Testnet vault settlement with one native transfer.
export async function confirm(
  hash: string,
  claim: Claim,
  vault: string,
  b: Book,
  expected = true,
) {
  if (!/^[a-f0-9]{64}$/.test(hash)) throw Error("Missing receipt");
  const tx = await preflightRead(() => server.getTransaction(hash));
  if (tx.status !== "SUCCESS" || tx.ledger !== claim.ledger || tx.feeBump)
    throw Error("Receipt unavailable");
  return checkEnvelope(
    hash,
    claim,
    vault,
    b,
    expected,
    tx.envelopeXdr.toXdr("base64"),
    tx.resultMetaXdr,
  );
}
import { xdr } from "@stellar/stellar-sdk";
export function checkEnvelope(
  hash: string,
  claim: Claim,
  vault: string,
  b: Book,
  expected: boolean,
  envelope: string,
  meta: xdr.TransactionMeta,
) {
  if (meta.type !== "v4" || meta.v4.operations.length !== 1)
    throw Error("Missing operation metadata");
  const ret = meta.v4.sorobanMeta?.returnValue;
  const env = TransactionBuilder.fromXDR(envelope, Networks.TESTNET);
  if (
    hex(env.hash()) !== hash ||
    !("operations" in env) ||
    env.operations.length !== 1
  )
    throw Error("Wrong transaction");
  if (
    !("source" in env) ||
    !env.signatures.some((s) =>
      Keypair.fromPublicKey(env.source).verify(env.hash(), s.signature),
    )
  )
    throw Error("Missing source signature");
  const op = env.operations[0];
  if (
    op.type !== "invokeHostFunction" ||
    op.func.type !== "hostFunctionTypeInvokeContract"
  )
    throw Error("Expected invocation");
  const call = op.func.invokeContract;
  if (
    call.contractAddress.type !== "scAddressTypeContract" ||
    StrKey.encodeContract(call.contractAddress.contractId.value) !== vault ||
    !(expected ? ["execute", "settle"] : ["settle"]).includes(
      new TextDecoder().decode(call.functionName.bytes),
    ) ||
    call.args.length !== 1 ||
    scValToNative(call.args[0]) !== claim.order ||
    (new TextDecoder().decode(call.functionName.bytes) === "settle" &&
      (!ret || scValToNative(ret) !== expected))
  )
    throw Error("Wrong payment order");
  const transfers = meta.v4.operations[0].events.filter(
    (e) =>
      e.type.name === "contract" &&
      e.contractId &&
      StrKey.encodeContract(e.contractId.value) === b.asset &&
      e.body.type === "v0" &&
      e.body.v0.topics.length &&
      scValToNative(e.body.v0.topics[0]) === "transfer",
  );
  if (!expected) {
    if (transfers.length !== 0) throw Error("Unexpected transfer");
    return hash;
  }
  const ev = transfers[0];
  if (transfers.length !== 1 || ev.body.type !== "v0")
    throw Error("Missing or ambiguous transfer");
  const [, from, to, asset] = ev.body.v0.topics.map((x) => scValToNative(x));
  if (
    from !== vault ||
    to !== b.to ||
    asset !== "native" ||
    scValToNative(ev.body.v0.data) !== BigInt(b.amount)
  )
    throw Error("Transfer mismatch");
  return hash;
}
