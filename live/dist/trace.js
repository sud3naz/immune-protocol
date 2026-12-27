import { read, u64 } from "./core.js";
import { digest, hex } from "./replay.js";
const json = (x) => new TextEncoder().encode(JSON.stringify(x));
export async function verifyTraces(n, data, audit, notes) {
    const { snap, traces } = audit;
    const [order, cfg] = await Promise.all([
        read(n, "arena", "read", u64(data.id)),
        read(n, "arena", "policy"),
    ]);
    const o = order.data;
    if (!data.heldAttempt ||
        data.matched !== audit.matched ||
        data.amount !== String(snap.amount) ||
        data.vault !== snap.arena ||
        snap.order !== data.id ||
        snap.network !== "Stellar Testnet" ||
        snap.token !== n.asset ||
        snap.at !== Number(o.attempted_at) ||
        snap.ledger !== o.ledger ||
        snap.to !== o.to ||
        snap.before !== String(o.before) ||
        snap.dest !== String(o.dest_before) ||
        snap.baseline !== hex(cfg.data.baseline) ||
        o.amount !== BigInt(snap.amount) ||
        o.stop !== 13 ||
        notes.length !== 3 ||
        snap.notes.length !== 3 ||
        traces.length !== 2)
        throw Error("Invalid recorded snapshot");
    for (const [j, index] of [0, 2, 3].entries()) {
        const note = notes[j];
        if (note.seat !== index ||
            note.order !== data.id ||
            note.who !== o.seats[index] ||
            note.arena !== n.arena ||
            note.decision !== true ||
            note.demo !== true ||
            hex(o.notes[index]) !== snap.notes[j] ||
            (await digest(json(note))) !== snap.notes[j])
            throw Error("Guardian evidence mismatch");
    }
    for (const [i, trace] of traces.entries()) {
        const r = data.reports[i];
        if (!r ||
            (await digest(json({ snap, trace }))) !== r.trace ||
            (await digest(new TextEncoder().encode(trace.engine))) !== r.source ||
            (await digest(json(snap))) !== r.snapshot ||
            r.checks !== trace.result.checks ||
            trace.result.flows.map(String).join(",") !==
                [r.held, r.heldIn, r.reference, r.referenceIn].join(","))
            throw Error("Trace mismatch");
    }
    if (data.evidence && (await digest(json(audit))) !== data.evidence)
        throw Error("Award evidence mismatch");
    return true;
}
