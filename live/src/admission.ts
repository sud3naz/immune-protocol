// Offline exchange of the candidate's narrowly scoped Testnet authorization.
// The issuer holds a separate fee account and never receives the participant secret.
import {
  Address,
  Networks,
  authorizeEntry,
  nativeToScVal as v,
  Keypair,
  xdr,
  rpc,
} from "@stellar/stellar-sdk";
import { addr, raw, server } from "./core.js";
import { net, local } from "./sdk.js";
import { ticket, status, u, identity } from "./arena.js";
import { certificate } from "./proof.js";
export async function requireCertificate(p: Nomination) {
  argumentsFor(p);
  const cert = await certificate(p.round - 1, p.account);
  if (
    !cert ||
    cert.model !== p.model ||
    cert.last !== p.round ||
    cert.first !== p.round - 1
  )
    throw Error("Missing matching execution certificate");
}
export interface Nomination {
  account: string;
  model: string;
  operator: string;
  family: number;
  flow: boolean;
  expires: number;
  round: number;
}
function obj(o: Record<string, xdr.ScVal>) {
  return v(o, {
    type: Object.fromEntries(Object.keys(o).map((k) => [k, ["symbol", null]])),
  });
}
function bytes(s: string) {
  if (!/^[a-f0-9]{64}$/.test(s) || /^0+$/.test(s))
    throw Error("Invalid digest");
  return v(Buffer.from(s, "hex"));
}
export function argumentsFor(p: Nomination) {
  if (
    !/^G[A-Z2-7]{55}$/.test(p.account) ||
    p.family < 1 ||
    typeof p.flow !== "boolean" ||
    !Number.isSafeInteger(p.expires) ||
    p.round < 2
  )
    throw Error("Invalid nomination");
  const z = u(0);
  const m = obj({
    key: addr(p.account),
    model: bytes(p.model),
    operator: bytes(p.operator),
    family: u(p.family),
    flow: v(p.flow),
    expires: v(BigInt(p.expires), { type: "u64" }),
    revoked: v(false),
    benchmark: v(Buffer.alloc(32)),
    history: obj({
      caught: z,
      allowed: z,
      missed: z,
      false_alarm: z,
      offline_good: z,
      offline_bad: z,
    }),
  });
  return [m, u(p.round), v([z, u(1)]), v([z, u(1)])];
}
export function verifyScope(
  entry: xdr.SorobanAuthorizationEntry,
  p: Nomination,
) {
  const root = entry.rootInvocation,
    c = entry.credentials,
    f = root.function;
  const who =
    "address" in c ? c.address : "addressV2" in c ? c.addressV2 : null;
  const args = argumentsFor(p);
  if (
    !who ||
    Address.fromScAddress(who.address).toString() !== p.account ||
    root.subInvocations.length ||
    !("contractFn" in f) ||
    Address.fromScAddress(f.contractFn.contractAddress).toString() !==
      net.arena ||
    f.contractFn.functionName.toString() !== "promote" ||
    f.contractFn.args.length !== args.length ||
    args.some((a, i) => a.toXdr("hex") !== f.contractFn.args[i].toXdr("hex"))
  )
    throw Error("Unrecognized authorization scope");
}
export async function propose(p: Nomination) {
  await requireCertificate(p);
  const rawTx = raw(
    await server.getAccount(net.payer),
    net.arena,
    "promote",
    ...argumentsFor(p),
  );
  const sim = await server.simulateTransaction(rawTx);
  if (!rpc.Api.isSimulationSuccess(sim) || !sim.result)
    throw Error("Admission simulation rejected");
  const entry = sim.result.auth.find((a) => {
    const c = a.credentials;
    const x =
      "address" in c ? c.address : "addressV2" in c ? c.addressV2 : null;
    return x && Address.fromScAddress(x.address).toString() === p.account;
  });
  if (!entry) throw Error("Missing candidate authorization");
  verifyScope(entry, p);
  return { nomination: p, entry: entry.toXdr("base64") };
}
export async function consent(
  request: { nomination: Nomination; entry: string },
  signer: Keypair = local(),
) {
  const { nomination: p } = request;
  if (p.account !== signer.publicKey()) throw Error("Different account");
  const entry = xdr.SorobanAuthorizationEntry.fromXdr(request.entry, "base64");
  verifyScope(entry, p);
  await requireCertificate(p);
  const current = await status();
  if (
    !current.locked ||
    current.id !== p.round ||
    (await identity(p.account)).registered
  )
    throw Error("Stale application");
  for (const id of [p.round - 1, p.round]) {
    const t = await ticket(id, p.account);
    if (!t?.passed || t.model !== p.model)
      throw Error("Qualification mismatch");
  }
  const ledger = await server.getLatestLedger();
  const life = p.expires - Number(ledger.closeTime);
  if (life < 1800 || life > 30 * 86400) throw Error("Invalid term");
  const signed = await authorizeEntry(
    entry,
    signer,
    ledger.sequence + 60,
    Networks.TESTNET,
  );
  return { nomination: p, entry: signed.toXdr("base64") };
}
