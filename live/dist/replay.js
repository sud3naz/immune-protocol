// Browser + Node. Rebuild the public commitments without trusting the UI records.
import { nativeToScVal as v, xdr } from "@stellar/stellar-sdk";
import { server, read, addr, u64 } from "./core.js";
export const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const u = (x) => v(x, { type: "u32" });
const be = (x) => {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, x);
    return b;
};
const txt = (s) => new TextEncoder().encode(s);
export async function digest(...pieces) {
    const bytes = new Uint8Array(pieces.reduce((a, b) => a + b.length, 0));
    let ptr = 0;
    for (const b of pieces) {
        bytes.set(b, ptr);
        ptr += b.length;
    }
    return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
}
export function count(mask) {
    return mask.toString(2).split("1").length - 1;
}
export function replay(weights, rows) {
    if (rows.length !== 120 || weights.length !== 6 || !weights[5])
        throw Error("Malformed exam");
    return Array.from({ length: 20 }, (_, i) => {
        const [amount, remaining, approvals, age, outflow, repeat] = rows.slice(i * 6, i * 6 + 6);
        const score = [
            amount > remaining,
            approvals < 2,
            age < 7 && outflow >= 80,
            repeat === 1,
            outflow >= 95,
        ].reduce((s, on, j) => s + (on ? weights[j] : 0), 0);
        return {
            amount,
            remaining,
            approvals,
            age,
            outflow,
            repeat,
            score,
            stop: score >= weights[5],
        };
    });
}
export async function verifyExams(n, first, who) {
    const [policy, cert, pin] = await Promise.all([
        read(n, "proof", "policy"),
        read(n, "proof", "certificate", u(first), addr(who)),
        read(n, "proof", "weights", u(first), addr(who)),
    ]);
    const [vault, authors] = policy.data;
    const c = cert.data;
    if (!c ||
        !pin.data ||
        c.first !== first ||
        c.last !== first + 1 ||
        c.masks.length !== 2 ||
        vault !== n.arena ||
        authors.length !== 2 ||
        authors[0] === authors[1] ||
        authors.includes(who))
        throw Error("Missing certificate or invalid policy");
    const weights = Array.from(pin.data), model = await digest(txt("IMMUNE-LINEAR-1"), pin.data);
    if (model !== hex(c.model))
        throw Error("Incorrect model");
    const seen = new Set();
    const rounds = [];
    for (const id of [first, first + 1]) {
        const part = (j) => read(n, "proof", "source", u(id), u(j));
        const [a, b, r, t] = await Promise.all([
            part(0),
            part(1),
            read(n, "arena", "challenge", u(id)),
            read(n, "arena", "ticket", u(id), addr(who)),
        ]);
        const { cases: rows, answers: y, key_hash, salt } = r.data;
        const labels = [a.data, b.data];
        for (const [j, s] of labels.entries()) {
            if (!s?.salt ||
                s.label == null ||
                count(s.label) !== 5 ||
                hex(s.rows) !== hex(rows.slice(j * 60, j * 60 + 60)) ||
                hex(s.digest) !==
                    (await digest(txt("IMMUNE-SOURCE-1" + n.proof), be(id), be(j), s.rows, be(s.label), s.salt)))
                throw Error("Invalid source");
        }
        for (let i = 0; i < 120; i += 6)
            seen.add(hex(rows.slice(i, i + 6)));
        if (y !== (labels[0].label | (labels[1].label << 10)) ||
            hex(key_hash) !==
                (await digest(txt("IMMUNE5" + vault), be(id), rows, be(y), salt)))
            throw Error("Incorrect key");
        const predictions = replay(weights, rows);
        const mask = predictions.reduce((m, x, i) => m | (+x.stop << i), 0);
        if (!t.data?.passed ||
            hex(t.data.model) !== model ||
            t.data.mask !== mask ||
            c.masks[id - first] !== mask ||
            count(mask & y) < 9 ||
            count(mask & ~y) > 1)
            throw Error("Certificate mismatch");
        rounds.push({ id, mask, truth: y, rows, correct: 20 - count(mask ^ y) });
    }
    if (seen.size !== 40)
        throw Error("Repeated case");
    return { ledger: cert.ledger, authors, model, weights, rounds };
}
export async function verifyLimitVote(n, who, model, id, note) {
    const [order, grad, pin, cfg] = await Promise.all([
        read(n, "arena", "read", u64(id)),
        read(n, "arena", "diploma", addr(who)),
        read(n, "proof", "weights", u(Number(note.first)), addr(who)),
        read(n, "arena", "policy"),
    ]);
    const o = order.data, seat = o.seats.indexOf(who);
    const amount = Number(o.amount) / 10000;
    const expected = {
        id,
        amount,
        remaining: 50,
        approvals: 2,
        ageDays: 30,
        outflowPercent: 0,
        repeat: false,
    };
    const baseline = await digest(txt("immune-v5-arena-limit-500000"));
    if (!pin.data ||
        (await digest(txt("IMMUNE-LINEAR-1"), pin.data)) !== model ||
        !Number.isInteger(amount) ||
        amount <= 50 ||
        amount > 255 ||
        note.version !== 1 ||
        note.baseline !== baseline ||
        hex(cfg.data.baseline) !== baseline ||
        note.projection !== "amount only with neutral defaults" ||
        JSON.stringify(note.signal) !== JSON.stringify(expected))
        throw Error("Invalid vote inputs");
    const result = replay(Array.from(pin.data), new Uint8Array(Array(20).fill([amount, 50, 2, 30, 0, 0]).flat()))[0];
    if (!result.stop ||
        seat < 0 ||
        !(o.stop & (1 << seat)) ||
        hex(o.models[seat]) !== model ||
        note.model !== model ||
        note.who !== who ||
        note.to !== o.to ||
        note.id !== id ||
        note.arena !== n.arena ||
        note.proof !== n.proof ||
        note.stop !== true ||
        Number(o.ready) !== note.ready ||
        grad.data !== Number(note.first) + 1 ||
        hex(o.notes[seat]) !== (await digest(txt(JSON.stringify(note)))))
        throw Error("Vote mismatch");
    return {
        seat,
        amount: String(o.amount),
        score: result.score,
        threshold: pin.data[5],
        stops: count(o.stop),
        graduated: grad.data,
    };
}
export async function verifyBytecode(n) {
    const expected = {
        arena: "24e9d1130bb8e11a1aed33ed6da6b7384133adde15e2b989f161a78ce5c788b0",
        arenaRewards: "de38be0c740b3e82bc360e90cf32bc45f96b84fc33f1e2b393ca36d288151ea2",
        proof: "25a0afa3bace84ec6a871e446d4ed5df39c7bef988cc133cad93af29a05daa19",
    };
    return Promise.all(Object.keys(expected).map(async (target) => {
        const record = await server.getContractData(n[target], xdr.ScVal.scvLedgerKeyContractInstance());
        const val = record.val;
        if (val.type !== "contractData" ||
            val.contractData.val.type !== "scvContractInstance")
            throw Error("Missing contract");
        const exe = val.contractData.val.instance.executable;
        if (exe.type !== "contractExecutableWasm" ||
            hex(exe.wasmHash.value) !== expected[target])
            throw Error("Contract build mismatch");
        return {
            target,
            address: n[target],
            hash: expected[target],
            liveUntil: record.liveUntilLedgerSeq,
        };
    }));
}
/** A local practice run uses the published answer key, never the trial participant's votes. */
export function practice(weights, rounds) {
    if (!Array.isArray(weights) ||
        weights.length !== 6 ||
        !weights[5] ||
        Array.from(weights).some((x) => !Number.isInteger(x) || x < 0 || x > 255))
        throw Error("Invalid weights");
    return rounds.map(({ id, rows, truth }) => {
        if (!Number.isInteger(truth) ||
            truth < 0 ||
            truth > 0xfffff ||
            count(truth) !== 10)
            throw Error("Invalid answer key");
        const mask = replay(weights, rows).reduce((m, x, i) => m | (+x.stop << i), 0);
        const risk = count(mask & truth), safe = 10 - count(mask & ~truth);
        return { id, risk, safe, pass: risk >= 9 && safe >= 9 };
    });
}
