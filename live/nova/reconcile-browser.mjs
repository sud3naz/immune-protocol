import {
  Account,
  Contract,
  Networks,
  TransactionBuilder,
  Address,
  nativeToScVal as v,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk/base";

const contract = "CACGZBR47OLSLOM27C7VJ55KMI6IFA4BA4VZHWTEQEGVD3BT74MTOKG2";
const hex = (bytes) =>
  Array.from(bytes, (n) => n.toString(16).padStart(2, "0")).join("");
const bytes = (s) => v(Uint8Array.from(s.match(/../g), (p) => parseInt(p, 16)));
export async function simulate(config, row, n) {
  if (
    config.contract !== contract ||
    !["3", "4"].includes(String(row.id)) ||
    !/^\d{1,38}$/.test(n) ||
    BigInt(n) < 1n
  )
    throw Error();
  const canonical = JSON.stringify(row.ctx, (_, x) =>
    x && typeof x === "object" && !Array.isArray(x)
      ? Object.fromEntries(
          Object.keys(x)
            .sort()
            .map((k) => [k, x[k]]),
        )
      : x,
  );
  if (
    hex(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(canonical),
        ),
      ),
    ) !== row.context
  )
    throw Error();
  const tx = new TransactionBuilder(new Account(config.payee, "0"), {
    fee: "1000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(
      new Contract(contract).call(
        "check",
        v(row.id, { type: "u32" }),
        bytes(row.context),
        bytes(row.ctx.vendorToken),
        new Address(config.payee).toScVal(),
        v(BigInt(n), { type: "i128" }),
      ),
    )
    .setTimeout(60)
    .build();
  const response = await fetch("https://soroban-testnet.stellar.org", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: 1,
      jsonrpc: "2.0",
      method: "simulateTransaction",
      params: { transaction: tx.toXDR() },
    }),
    signal: AbortSignal.timeout(14000),
    redirect: "error",
  });
  if (!response.ok) throw Error();
  const { result } = await response.json();
  if (
    result?.error ||
    result?.restorePreamble ||
    !result?.latestLedger ||
    result?.results?.length !== 1
  )
    throw Error();
  const r = scValToNative(xdr.ScVal.fromXdr(result.results[0].xdr, "base64"));
  if (
    r.requested !== BigInt(n) ||
    r.order_id !== row.id ||
    hex(r.context) !== row.context ||
    r.ceiling !== BigInt(row.ctx.po.amount) ||
    r.remaining !== r.ceiling - r.paid ||
    r.excess !== (r.requested > r.remaining ? r.requested - r.remaining : 0n)
  )
    throw Error();
  return { ...r, ledger: result.latestLedger };
}
