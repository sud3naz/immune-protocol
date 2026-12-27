import { nativeToScVal as v } from "@stellar/stellar-sdk";
import { net, local } from "./sdk.js";
import { send, u64, server } from "./core.js";
import { premium } from "./rewards.js";
import { verifyBytecode } from "./replay.js";
type Action = "dispute" | "close" | "collect";
type Case = Awaited<ReturnType<typeof premium>>;
export function validateAction(
  c: Case,
  now: number,
  action: Action,
  input?: string,
) {
  if (!c.evidence || !c.matched) throw Error("No qualifying claim");
  if (action === "dispute") {
    if (
      c.status !== "Notice" ||
      now >= c.until ||
      !input ||
      !/^(?!0{64}$)[a-f0-9]{64}$/.test(input)
    )
      throw Error("A nonzero reason digest and live notice are required");
  } else if (action === "close") {
    if (
      !["Notice", "Dispute", "Review"].includes(c.status) ||
      now < c.until ||
      input !== undefined
    )
      throw Error("Review or appeal window still open, or already closed");
  } else if (action === "collect") {
    if (
      c.status !== "Final" ||
      !input ||
      !/^[0-4]$/.test(input) ||
      !c.shares.some((x) => x.seat === Number(input) && !x.paid)
    )
      throw Error("No final unpaid share for this seat");
  } else throw Error("Unknown action");
}
export async function rewardAction(
  id: number,
  action: Action,
  input?: string,
  signer = local(),
) {
  await verifyBytecode(net);
  const c = await premium(net, id);
  validateAction(
    c,
    Number((await server.getLatestLedger()).closeTime),
    action,
    input,
  );
  const receipt =
    action === "dispute"
      ? await send(
          net,
          signer,
          "challenge",
          u64(id),
          v(Buffer.from(input!, "hex")),
        )
      : action === "close"
        ? await send(net, signer, "close", u64(id))
        : await send(
            net,
            signer,
            "collect",
            u64(id),
            v(Number(input), { type: "u32" }),
          );
  const result =
    typeof receipt.receipt === "bigint" ? String(receipt.receipt) : null;
  return {
    action,
    id,
    hash: receipt.hash,
    ledger: receipt.ledger,
    account: receipt.account,
    paidStroops: result,
    recipient:
      action === "collect"
        ? c.shares.find((x) => x.seat === Number(input))?.account
        : undefined,
  };
}
