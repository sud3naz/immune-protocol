import { wasm10, rolling, historyLive, } from "./mandate.js";
import { bytes } from "./seven.js";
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
export async function load9(n, c, id, entry, history, priorHash, live = false) {
    if ((await server.getNetwork()).passphrase !==
        "Test SDF Network ; September 2015")
        throw Error("Not Testnet");
    const v10 = c.wasm === wasm10;
    const x = await loadSeats(n, c, id, v10 ? 10 : 9);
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
    if (!x.context || !x.identity)
        throw Error("No mandate");
    const [plan, assessment] = x.context;
    await historyLive(n, plan, history);
    const [consents, active, total] = await Promise.all([
        x.query("consent"),
        x.query("active"),
        x.query("spent"),
    ]);
    if (consents.length !== 3 ||
        consents.some((sig, i) => !Keypair.fromPublicKey(c.witnesses[i]).verify(bytes(x.identity), sig)) ||
        plan.until < x.o.expires ||
        assessment.spent > total)
        throw Error("Enrollment mismatch");
    const result9 = rolling(plan, x.inputs ?? plan.samples, b.to, b.amount, assessment.spent);
    const current = x.inputs ? await x.query("window") : plan.samples;
    const updated = rolling(plan, current, b.to, b.amount, total);
    if (Object.entries(result9).some(([key, value]) => assessment[key] !== value))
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
    if (live &&
        (!active || (!hold && (updated.budget || updated.high || updated.changed))))
        throw Error("Mandate inactive or exhausted");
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
export async function check9(c, x, seat, pair, stop, chain = false) {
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
export async function audit9(n, c, entry, history, id, receipts, pairs) {
    const hash = receipts[(c.wasm === wasm10 ? "v10-" : "v9-") + id + "-settle"];
    const x = await load9(n, c, id, entry, history);
    if (x.cancelled || x.prior)
        throw Error("Missing payment record");
    if (x.o.done) {
        if (x.hold || !x.paid || x.paid.order !== BigInt(id) || x.prior)
            throw Error("Wrong settlement");
        await confirm(hash, x.paid, c.vault, entry);
    }
    else {
        if (x.paid || !x.hold || !x.o.attempted_at)
            throw Error("Missing hold");
        await confirm(hash, { order: BigInt(id), ledger: x.o.ledger }, c.vault, entry, false);
    }
    const rows = await Promise.all(x.o.seats.map(async (_, seat) => {
        const bit = 1 << seat;
        if (!((x.o.stop | x.o.clear) & bit))
            return null;
        const stop = !!(x.o.stop & bit);
        await check9(c, x, seat, pairs[seat], stop, true);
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
        amount: String(x.o.amount),
        to: x.o.to,
        risk: x.risk,
        ...(x.inputs ? { samples: x.inputs.map(String) } : {}),
        mandate: x.identity,
        paid: x.o.done,
        previous: null,
        ledger: x.o.done ? x.paid.ledger : x.o.ledger,
        votes,
    };
}
