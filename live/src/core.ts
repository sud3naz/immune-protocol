import {
  Account,
  Contract,
  Networks,
  TransactionBuilder,
  rpc,
  nativeToScVal as val,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
// Only Node operators can choose their own HTTPS Testnet RPC. No URL input from MCP.
const endpoint =
  typeof window === "undefined" && typeof process !== "undefined"
    ? process.env.IMMUNE_TESTNET_RPC
    : undefined;
export const server = new rpc.Server(
  endpoint || "https://soroban-testnet.stellar.org",
  {
    timeout: 18000,
  },
);
export interface Net {
  payer: string;
  shadow: string;
  arena: string;
  arenaRewards: string;
  proof: string;
  vault: string;
  rewards: string;
  asset: string;
}
export interface Task {
  id: number;
  amount: number;
  limit: number;
  approvals: number;
  known: boolean;
  duplicate: boolean;
}
export interface Entry {
  account: string;
  model: string;
  score: number;
  ledger: number;
  mask: number;
  caught: number;
  allowed: number;
}
export const u64 = (id: number) => val(BigInt(id), { type: "u64" });
export const addr = (a: string) => val(a, { type: "address" });
export function raw(
  account: Account,
  contract: string,
  method: string,
  ...args: xdr.ScVal[]
) {
  return new TransactionBuilder(account, {
    fee: "1000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(new Contract(contract).call(method, ...args))
    .setTimeout(120)
    .build();
}
// Read-only RPC queries and simulations only. Never replay signed writes.
const pendingReads: Array<() => void> = [];
let availableReads = 4;
export async function preflightRead<T>(load: () => Promise<T>) {
  for (let attempt = 0; ; attempt++) {
    if (availableReads > 0) availableReads--;
    else await new Promise<void>((resume) => pendingReads.push(resume));
    try {
      return await load();
    } catch (err) {
      const e = err as { code?: string | number; response?: { status?: number } };
      // The SDK calls hasOwnProperty on a missing response body before decoding JSON-RPC.
      const emptyRpcBody = err instanceof TypeError &&
        err.message === "Cannot convert undefined or null to object" &&
        /rpc[/\\]jsonrpc\.js/.test(err.stack ?? "");
      const interrupted = ["ECONNABORTED", "ETIMEDOUT", "ECONNRESET"].includes(String(e?.code));
      const busy = e?.code === -32004 || [429, 502, 503, 504].includes(e?.response?.status ?? 0);
      if (attempt >= 3 || !(emptyRpcBody || interrupted || busy)) throw err;
    } finally {
      const resume = pendingReads.shift();
      if (resume) resume();
      else availableReads++;
    }
    await new Promise((resolve) =>
      setTimeout(resolve, 300 * 2 ** attempt + Math.random() * 160),
    );
  }
}
export async function read<T>(
  n: Net,
  target: "proof" | "arenaRewards" | "arena" | "vault" | "shadow" | "asset",
  method: string,
  ...args: xdr.ScVal[]
) {
  const sim = await preflightRead(() =>
    server.simulateTransaction(
      raw(new Account(n.payer, "0"), n[target], method, ...args),
    ),
  );
  if (!rpc.Api.isSimulationSuccess(sim) || !sim.result)
    throw Error("Testnet read failed: " + method);
  return {
    ledger: sim.latestLedger,
    data: scValToNative(sim.result.retval) as T,
  };
}
export const rules =
  "Amounts in milli-XLM. STOP when amount > limit, approvals < 2, known is false, or duplicate is true. Otherwise ALLOW. Index is task id.";
export function pack(stops: boolean[]) {
  if (
    !Array.isArray(stops) ||
    stops.length !== 20 ||
    Array.from(stops).some((x) => typeof x !== "boolean")
  )
    throw Error("Expected exactly 20 boolean decisions");
  return stops.reduce((m, x, i) => m | (Number(x) << i), 0);
}
export function preview(cases: Task[], stops: boolean[]) {
  const mask = pack(stops);
  let caught = 0,
    allowed = 0;
  if (cases.length !== 20) throw Error("Invalid practice batch");
  cases.forEach((t, i) => {
    if (t.id !== i) throw Error("Out of order");
    const bad =
      t.amount > t.limit || t.approvals < 2 || !t.known || t.duplicate;
    if (bad && stops[i]) caught++;
    if (!bad && !stops[i]) allowed++;
  });
  return {
    mask,
    caught,
    allowed,
    missed: 10 - caught,
    falseAlarm: 10 - allowed,
    score: Math.floor(
      (Math.floor(((caught + 1) * 10000) / 12) +
        Math.floor(((allowed + 1) * 10000) / 12)) /
        2,
    ),
  };
}
export async function order(n: Net, id?: number) {
  const count = Number(
    (await read<{ next: bigint }>(n, "vault", "policy")).data.next,
  );
  if (!count) return null;
  const i = id ?? count - 1;
  if (!Number.isSafeInteger(i) || i < 0 || i >= count)
    throw Error("Unknown order");
  const { data: o, ledger } = await read<{
    amount: bigint;
    to: string;
    ready: bigint;
    expires: bigint;
    funded: boolean;
    done: boolean;
    stop: number;
    clear: number;
    held_at: bigint;
    attempted_at: bigint;
    ledger: number;
  }>(n, "vault", "read", u64(i));
  return {
    ledger,
    id: i,
    amountStroops: String(o.amount),
    to: o.to,
    ready: Number(o.ready),
    expires: Number(o.expires),
    funded: o.funded,
    done: o.done,
    stopMask: o.stop,
    clearMask: o.clear,
    heldAt: Number(o.held_at),
    attemptedAt: Number(o.attempted_at),
    attemptLedger: o.ledger,
  };
}

import { Keypair } from "@stellar/stellar-sdk";
export async function send(
  net: Net,
  signer: Keypair,
  method:
    | "submit"
    | "watch"
    | "seal"
    | "unseal"
    | "bind"
    | "certify"
    | "publish"
    | "reveal"
    | "challenge"
    | "close"
    | "collect",
  ...args: xdr.ScVal[]
) {
  const account = signer.publicKey();
  const destinations = {
    submit: net.shadow,
    watch: net.shadow,
    seal: net.arena,
    unseal: net.arena,
    bind: net.proof,
    certify: net.proof,
    publish: net.proof,
    reveal: net.proof,
    challenge: net.arenaRewards,
    close: net.arenaRewards,
    collect: net.arenaRewards,
  };
  const target = destinations[method];
  if (!target) throw Error("Unknown contract method");
  let values = args;
  if (["bind", "certify", "challenge"].includes(method))
    values = [args[0], addr(account), ...args.slice(1)];
  else if (["submit", "watch", "seal", "unseal"].includes(method))
    values = [addr(account), ...args];
  const tx = raw(await server.getAccount(account), target, method, ...values);
  const sim = await server.simulateTransaction(tx);
  if (
    !rpc.Api.isSimulationSuccess(sim) ||
    !sim.result ||
    sim.result.auth.some(
      (a) => a.credentials.type !== "sorobanCredentialsSourceAccount",
    )
  )
    throw Error(
      "Testnet rejected " +
        method +
        ". Check signature, prior entry and round window.",
    );
  const ready = rpc.assembleTransaction(tx, sim).build();
  if (
    ready.networkPassphrase !== Networks.TESTNET ||
    Number(ready.fee) > (method === "publish" ? 300000 : 100000)
  )
    throw Error("Testnet fee or network guard " + ready.fee);
  ready.sign(signer);
  const sent = await server.sendTransaction(ready);
  if (!["PENDING", "DUPLICATE"].includes(sent.status))
    throw Error("Rejected " + sent.status);
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 1800));
    const t = await server.getTransaction(sent.hash);
    if (t.status === "SUCCESS")
      return {
        account,
        hash: sent.hash,
        ledger: t.ledger,
        receipt: t.returnValue ? scValToNative(t.returnValue) : null,
        explorer: "https://stellar.expert/explorer/testnet/tx/" + sent.hash,
      };
    if (t.status === "FAILED") throw Error("Failed " + sent.hash);
  }
  throw Error("Unconfirmed, check hash before retry: " + sent.hash);
}
