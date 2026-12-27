import { type Manifest, type Evidence } from "./seven.js";
import { type Net } from "./core.js";
import { type Book, type Bill, type Claim } from "./books.js";
export type Config8 = Manifest & {
    books: string[];
};
export declare const seats8: number[][];
export declare const pairs8: (seat: number) => number[];
export declare function evaluate(w: Uint8Array, amount: bigint, duplicate: boolean): {
    score: number;
    threshold: number;
    veto: boolean;
};
export declare function load8(n: Net, c: Config8, id: number, entry: Book, priorHash?: string, live?: boolean): Promise<{
    seat8: (seat: number) => Promise<{
        checks: {
            score: number;
            threshold: number;
            veto: boolean;
            ref: string;
            previous: string | null | undefined;
            model: string;
        };
        required: boolean;
        who: string;
        first: number;
        seat: number;
        revoked: boolean;
        model: string;
        subject: (stop: boolean) => Promise<string>;
    }>;
    b: Bill;
    paid: Claim | null;
    cancelled: boolean;
    inputs: bigint[] | null;
    prior: {
        order: bigint;
        ledger: number;
    } | null;
    context: [import("./mandate.js").Plan, import("./mandate.js").Risk] | null;
    identity: string | null;
    id: number;
    o: {
        seats: string[];
        models: Uint8Array[];
        to: string;
        amount: bigint;
        ready: bigint;
        expires: bigint;
        stop: number;
        clear: number;
        done: boolean;
        attempted_at: bigint;
        ledger: number;
    };
    query: <T>(method: string, ...args: import("@stellar/stellar-sdk/xdr").ScVal[]) => Promise<T>;
    seatInfo: (seat: number) => Promise<{
        who: string;
        first: number;
        seat: number;
        revoked: boolean;
        model: string;
        subject: (stop: boolean) => Promise<string>;
    }>;
    memo: string;
    g: {
        proof: string;
        engine: Uint8Array;
        witnesses: Uint8Array[];
        tee: boolean;
    };
}>;
export declare function check8(c: Config8, x: Awaited<ReturnType<typeof load8>>, seat: number, pair: Evidence[], stop: boolean, chain?: boolean): Promise<{
    index: number;
    signature: string;
    report: string;
}[]>;
export declare function audit8(n: Net, c: Config8, entry: Book, id: number, receipts: Record<string, string>, pairs: Record<number, Evidence[]>): Promise<{
    id: number;
    ref: string;
    hash: string;
    paid: boolean;
    previous: number | null;
    ledger: number;
    votes: {
        seat: number;
        stop: boolean;
        keys: number[];
        score: number;
        llm: string[];
    }[];
}>;
