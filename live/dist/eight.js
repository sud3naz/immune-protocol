import { nativeToScVal as v, Keypair } from "@stellar/stellar-sdk";
import { loadSeats, verifyStatements, } from "./seven.js";
import { addr, read, u64, server } from "./core.js";
import { reconcile, confirm, } from "./books.js";
import { hex, digest } from "./replay.js";
export const seats8 = [
    [0, 1],
    [1, 2],
    [1, 2],
    [0, 2],
    [0, 1],
];
export const pairs8 = (seat) => seats8[seat];
export function evaluate(w, amount, duplicate) {
    if (w.length !== 6 || !w[5])
        throw Error("Invalid model");
    const score = (amount > 500000n ? w[0] : 0) + (duplicate ? w[3] : 0);
    return { score, threshold: w[5], veto: score >= w[5] };
}
export async function load8(n, c, id, entry, priorHash, live = false) {
    if ((await server.getNetwork()).passphrase !==
        "Test SDF Network ; September 2015")
        throw Error("Not Testnet");
    const x = await loadSeats(n, c, id, 8);
    const g = x.g;
    const k = v(new TextEncoder().encode(x.memo));
    const [b, paid, cancelled, policy] = await Promise.all([
        x.query("invoice", k),
        x.query("paid", k),
        x.query("cancelled", k),
        x.query("policy"),
    ]);
    if (c.tee ||
        g.books.length !== 2 ||
        g.books.some((pk, i) => hex(pk) !== hex(Keypair.fromPublicKey(c.books[i]).rawPublicKey())) ||
        policy.asset !== n.asset ||
        b.to !== x.o.to ||
        b.amount !== x.o.amount ||
        b.until < x.o.expires)
        throw Error("Policy mismatch");
    await reconcile(c, entry, b, n.asset, x.memo);
    const prior = x.prior;
    if (prior) {
        if (prior.order >= BigInt(id) ||
            paid?.order !== prior.order ||
            paid.ledger !== prior.ledger ||
            !priorHash)
            throw Error("Missing previous settlement");
        const [old, ref] = await Promise.all([
            x.query("read", u64(Number(prior.order))),
            x.query("memo", u64(Number(prior.order))),
        ]);
        if (!old.done ||
            old.amount !== b.amount ||
            old.to !== b.to ||
            new TextDecoder().decode(ref) !== x.memo)
            throw Error("Wrong invoice");
        await confirm(priorHash, prior, c.vault, entry);
    }
    if (live &&
        (cancelled ||
            (!prior && paid) ||
            BigInt((await server.getLatestLedger()).closeTime) >= x.o.ready))
        throw Error("Order no longer open");
    async function seat8(seat) {
        const info = await x.seatInfo(seat);
        const w = (await read(n, "proof", "weights", v(info.first, { type: "u32" }), addr(info.who))).data;
        if ((await digest(new TextEncoder().encode("IMMUNE-LINEAR-1"), w)) !==
            info.model)
            throw Error("Weight mismatch");
        const result = evaluate(w, b.amount, !!prior);
        const checks = {
            ref: x.memo,
            previous: prior ? priorHash : null,
            model: info.model,
            ...result,
        };
        return { ...info, checks, required: !!prior || result.veto };
    }
    return { ...x, seat8, b, paid, cancelled };
}
export async function check8(c, x, seat, pair, stop, chain = false) {
    const info = await x.seat8(seat);
    if (pair.length !== 2 ||
        pair.some((p, j) => p.seat !== seat ||
            p.index !== pairs8(seat)[j] ||
            JSON.stringify(p.record.checks) !== JSON.stringify(info.checks)))
        throw Error("Operator or calculation mismatch");
    const stamps = chain
        ? await x.query("evidence", u64(x.id), v(seat, { type: "u32" }))
        : undefined;
    if (chain && !stamps)
        throw Error("Missing stamps");
    return verifyStatements(c, await info.subject(stop), stop, x.o.amount, pair, stamps, info.required);
}
export async function audit8(n, c, entry, id, receipts, pairs) {
    const hash = receipts["v8-" + id + "-settle"];
    const x = await load8(n, c, id, entry, receipts["v8-0-settle"]);
    if (!x.paid || x.cancelled)
        throw Error("Missing payment record");
    if (x.o.done) {
        if (x.paid.order !== BigInt(id) || x.prior)
            throw Error("Wrong settlement");
        await confirm(hash, x.paid, c.vault, entry);
    }
    else {
        if (!x.prior || !x.o.attempted_at)
            throw Error("Missing hold");
        await confirm(hash, { order: BigInt(id), ledger: x.o.ledger }, c.vault, entry, false);
    }
    const rows = await Promise.all(x.o.seats.map(async (_, seat) => {
        const bit = 1 << seat;
        if (!((x.o.stop | x.o.clear) & bit))
            return null;
        const stop = !!(x.o.stop & bit);
        await check8(c, x, seat, pairs[seat], stop, true);
        return {
            seat,
            stop,
            keys: pairs8(seat),
            score: pairs[seat][0].record.checks.score,
            llm: pairs[seat].map((p) => p.record.run.output),
        };
    }));
    const votes = rows.filter((v) => v !== null);
    if (votes.length < 3 ||
        new Set(votes.flatMap((v) => v.keys)).size !== 3 ||
        !votes.some((v) => v.seat >= 3) ||
        !votes.some((v) => v.seat < 3) ||
        votes.some((v) => v.stop === x.o.done))
        throw Error("Missing consensus");
    return {
        id,
        ref: x.memo,
        hash,
        paid: x.o.done,
        previous: x.prior ? Number(x.prior.order) : null,
        ledger: x.o.done ? x.paid.ledger : x.o.ledger,
        votes,
    };
}
