import { Keypair, Networks, TransactionBuilder, nativeToScVal as v, } from "@stellar/stellar-sdk";
import { addr, server, u64, preflightRead } from "./core.js";
import { digest, hex } from "./replay.js";
import { bytes, u } from "./seven.js";
export const wasm9 = "d3b18e83cc2928d506528b612d34aa1aedcad0d99640f625c2c7900f0b04805a";
export const wasm10 = "6eea1bf2dc54f37d24d7700a5e6839e14e6a828f365e053c6414bdb4894971d0";
const utf = (s) => new TextEncoder().encode(s);
const median = (items) => [...items].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))[4];
export function behavior(p, to, amount, spent) {
    if (p.samples.length !== 9 ||
        p.samples.some((x) => x <= 0n || x > 500000n) ||
        amount <= 0n ||
        spent < 0n)
        throw Error("Invalid history");
    const m = median(p.samples), mad = median(p.samples.map((x) => (x > m ? x - m : m - x))), d = amount - m;
    return {
        median: m,
        mad,
        high: amount > 500000n || (4n * d > m && 6745n * d > 35000n * mad),
        changed: to !== p.recipient,
        spent,
        budget: amount + spent > 3n * m,
    };
}
export function planValue(p) {
    const raw = (a) => v(a.map((x) => v(x)));
    const obj = {
        recipient: addr(p.recipient),
        samples: v(p.samples.map((x) => v(x, { type: "i128" }))),
        transaction: v(p.transaction),
        ledger: u(p.ledger),
        until: u64(Number(p.until)),
        orgs: raw(p.orgs),
        controls: raw(p.controls),
        hosts: raw(p.hosts),
    };
    return v(obj, {
        type: Object.fromEntries(Object.keys(obj).map((k) => [k, ["symbol", null]])),
    });
}
export async function joinHash(n, c, p) {
    const pk = (keys) => v(keys.map((x) => v(new Uint8Array(Keypair.fromPublicKey(x).rawPublicKey()))));
    if ((c.wasm !== wasm9 && c.wasm !== wasm10) ||
        c.tee ||
        c.witnesses.length !== 3 ||
        c.books.length !== 2 ||
        new Set([...c.books, ...c.witnesses]).size !== 5)
        throw Error("Invalid roster");
    for (const a of [p.orgs, p.controls, p.hosts])
        if (a.length !== 3 ||
            new Set(a.map(hex)).size !== 3 ||
            a.some((k) => k.length !== 32 || !k.some(Boolean)))
            throw Error("Shared operator control");
    return digest(v([
        v(c.wasm === wasm10 ? "JOIN10" : "JOIN9", { type: "symbol" }),
        v(bytes(await digest(utf(Networks.TESTNET)))),
        addr(c.vault),
        addr(n.payer),
        addr(n.asset),
        v(bytes(c.engine)),
        pk(c.witnesses),
        pk(c.books),
        planValue(p),
    ]).toXdr());
}
export function verifyHistory(n, p, h) {
    if (h.source !== n.payer ||
        h.hash !== hex(p.transaction) ||
        h.to !== p.recipient ||
        h.ledger !== p.ledger ||
        h.entries.length !== 9 ||
        p.samples.length !== 9)
        throw Error("Unbound history");
    const t = TransactionBuilder.fromXDR(h.envelope, Networks.TESTNET);
    if (!("source" in t) ||
        t.source !== h.source ||
        hex(t.hash()) !== h.hash ||
        !t.signatures.some((s) => Keypair.fromPublicKey(h.source).verify(t.hash(), s.signature)) ||
        t.operations.length !== 9)
        throw Error("Unsigned history");
    for (const [i, o] of t.operations.entries()) {
        const x = p.samples[i];
        if (x <= 0n ||
            x > 500000n ||
            x !== BigInt(h.entries[i]) ||
            o.type !== "payment" ||
            o.source ||
            o.destination !== h.to ||
            !o.asset.isNative() ||
            o.amount !== "0." + String(x).padStart(7, "0"))
            throw Error("Payment sample mismatch");
    }
}
export async function historyLive(n, p, h) {
    verifyHistory(n, p, h);
    const t = await preflightRead(() => server.getTransaction(h.hash));
    if (t.status !== "SUCCESS" ||
        t.ledger !== p.ledger ||
        t.envelopeXdr.toXdr("base64") !== h.envelope)
        throw Error("Missing payment batch");
}
export function rolling(plan, samples, to, amount, spent) {
    const anchor = behavior(plan, to, amount, spent);
    const now = behavior({ ...plan, samples }, to, amount, spent);
    return { ...now, high: anchor.high || now.high, budget: anchor.budget };
}
