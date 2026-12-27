// Optional second transport. Never forward book fields, keys or model responses.
import { xdr } from "@stellar/stellar-sdk";
import { checkEnvelope } from "../dist/books.js";

export function matchHorizon(tx, hash, claim, vault, book, paid) {
  if (
    tx.successful !== true ||
    tx.hash !== hash ||
    tx.ledger !== claim.ledger ||
    tx.operation_count !== 1 ||
    typeof tx.result_meta_xdr !== "string" ||
    typeof tx.envelope_xdr !== "string"
  )
    throw Error("Horizon receipt mismatch");
  return checkEnvelope(
    hash,
    claim,
    vault,
    book,
    paid,
    tx.envelope_xdr,
    xdr.TransactionMeta.fromXdr(tx.result_meta_xdr, "base64"),
  );
}

export async function horizonCheck(origin, hash, claim, vault, book, paid) {
  if (!/^[a-f0-9]{64}$/.test(hash)) throw Error("Invalid transaction hash");
  const url = new URL(origin);
  const rpc = new URL(
    process.env.IMMUNE_TESTNET_RPC || "https://soroban-testnet.stellar.org",
  );
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/" ||
    url.hostname === rpc.hostname
  )
    throw Error("Choose a separate HTTPS Horizon origin");
  const response = await fetch(new URL("/transactions/" + hash, url), {
    signal: AbortSignal.timeout(10000),
    redirect: "error",
  });
  if (!response.ok) throw Error("Horizon unavailable: " + response.status);
  return matchHorizon(await response.json(), hash, claim, vault, book, paid);
}

export async function verifyPrior(x, vault, book) {
  const origin = process.env.IMMUNE_SECOND_HORIZON;
  if (origin !== undefined && x.prior)
    await horizonCheck(
      origin,
      process.env.IMMUNE_PRIOR_TX,
      x.prior,
      vault,
      book,
      true,
    );
}
