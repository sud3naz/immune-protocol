import { read, server, u64, type Net } from "./core.js";
import { nativeToScVal as v, Address, xdr } from "@stellar/stellar-sdk";
type Claim = {
  status: string[];
  until: bigint;
  yes: number;
  no: number;
  loss: bigint;
  award: bigint;
  collected: number;
  finding: {
    credited: number;
    evidence: Uint8Array;
    replay: bigint;
    legitimate: bigint;
    offset: bigint;
    residual: bigint;
  };
};
type Replay = {
  replay: {
    snapshot: Uint8Array;
    reference_in: bigint;
    held_in: bigint;
    reference_out: bigint;
    held_out: bigint;
    prior_checks: boolean;
  };
  source: Uint8Array;
  trace: Uint8Array;
};
const hex = (a: Uint8Array) =>
  Array.from(a, (x) => x.toString(16).padStart(2, "0")).join("");
export function split(total: bigint, mask: number, collected: number) {
  if (
    total < 0n ||
    !Number.isInteger(mask) ||
    mask <= 0 ||
    mask > 31 ||
    !Number.isInteger(collected) ||
    collected < 0 ||
    collected > 31 ||
    (collected & mask) !== collected
  )
    throw Error("Invalid case");
  const seats = [0, 1, 2, 3, 4].filter((i) => mask & (1 << i)),
    n = BigInt(seats.length);
  return seats.map((seat, i) => ({
    seat,
    amount: String(total / n + (BigInt(i) < total % n ? 1n : 0n)),
    paid: !!(collected & (1 << seat)),
  }));
}
export function calculateLoss(
  f: Pick<Claim["finding"], "replay" | "legitimate" | "offset" | "residual">,
) {
  if (f.replay <= 0n || f.legitimate < 0n || f.offset < 0n || f.residual < 0n)
    throw Error("Invalid loss components");
  const net = f.replay - f.legitimate - f.offset - f.residual;
  return net > 0n ? net : 0n;
}
export async function premium(n: Net, id: number) {
  if (!Number.isSafeInteger(id) || id < 0) throw Error("Invalid order");
  const key = u64(id);
  const report = (i: number) =>
    read<Replay | null>(
      n,
      "arenaRewards",
      "report",
      key,
      v(i, { type: "u32" }),
    );
  const [rules, order, matched, left, right] = await Promise.all([
    read<{ vault: string; asset: string; ceiling: bigint }>(
      n,
      "arenaRewards",
      "policy",
    ),
    read<{
      amount: bigint;
      expires: bigint;
      attempted_at: bigint;
      done: boolean;
      seats: string[];
    }>(n, "arena", "read", key),
    read<boolean>(n, "arenaRewards", "matched", key),
    report(0),
    report(1),
  ]);
  if (rules.data.vault !== n.arena || rules.data.asset !== n.asset)
    throw Error("Unexpected reward pool");
  const o = order.data;
  const reports = [left, right].map(({ data: r }) =>
    r
      ? {
          checks: r.replay.prior_checks,
          snapshot: hex(r.replay.snapshot),
          heldIn: String(r.replay.held_in),
          referenceIn: String(r.replay.reference_in),
          reference: String(r.replay.reference_out),
          held: String(r.replay.held_out),
          source: hex(r.source),
          trace: hex(r.trace),
        }
      : null,
  );
  // Query the persistent File key first. A labelled order can lack a claim.
  const fileKey = xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: Address.fromString(n.arenaRewards).toScAddress(),
      key: v([v("File", { type: "symbol" }), key]),
      durability: xdr.ContractDataDurability.persistent,
    }),
  );
  const record = await server.getLedgerEntries(fileKey);
  const claim = record.entries.length
    ? (await read<Claim>(n, "arenaRewards", "get", key)).data
    : null;
  if (claim && !matched.data) throw Error("Claim without qualifying reports");
  if (
    claim &&
    (claim.finding.replay !== o.amount ||
      calculateLoss(claim.finding) !== claim.loss ||
      claim.award < 0n ||
      claim.award > (claim.loss * 3n) / 100n ||
      claim.award > rules.data.ceiling)
  )
    throw Error("Inconsistent award");
  const [latest, locked, free] = await Promise.all([
    server.getLatestLedger(),
    read<bigint>(n, "arenaRewards", "locked"),
    read<bigint>(n, "arenaRewards", "free"),
  ]);
  const shares = claim
    ? split(claim.award, claim.finding.credited, claim.collected).map((s) => ({
        ...s,
        account: o.seats[s.seat],
      }))
    : [];
  return {
    network: "Testnet",
    unit: "stroop",
    observedAt: Number(latest.closeTime),
    pool: n.arenaRewards,
    vault: n.arena,
    id,
    amount: String(o.amount),
    expires: Number(o.expires),
    heldAttempt: !o.done && o.attempted_at > 0n,
    reports,
    matched: matched.data,
    ceiling: String(rules.data.ceiling),
    locked: String(locked.data),
    free: String(free.data),
    status:
      claim?.status[0] ??
      (matched.data
        ? "AwaitingReview"
        : reports.every(Boolean)
          ? "Ineligible"
          : "MissingReports"),
    until: Number(claim?.until ?? 0),
    deductions: claim
      ? {
          legitimate: String(claim.finding.legitimate),
          offset: String(claim.finding.offset),
          residual: String(claim.finding.residual),
        }
      : null,
    loss: claim ? String(claim.loss) : null,
    award: claim ? String(claim.award) : null,
    paid: String(
      shares.reduce((s, x) => (x.paid ? s + BigInt(x.amount) : s), 0n),
    ),
    shares,
    yes: claim?.yes,
    no: claim?.no,
    evidence: claim ? hex(claim.finding.evidence) : null,
    ledger: locked.ledger,
  };
}
