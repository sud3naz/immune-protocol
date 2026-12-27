import { type History } from "./mandate.js";
import { type Manifest, type Evidence } from "./seven.js";
import { type Net } from "./core.js";
import { type Book, type Bill, type Claim } from "./books.js";
export type Config9 = Manifest & {
    books: string[];
};
export declare const seats8: number[][];
export declare const pairs8: (seat: number) => number[];
export declare function evaluate(w: Uint8Array, amount: bigint, duplicate: boolean): {
    score: number;
    threshold: number;
    veto: boolean;
};
export declare function load9(n: Net, c: Config9, id: number, entry: Book, history: History, priorHash?: string, live?: boolean): Promise<{
    risk: {
        median: string;
        mad: string;
        high: boolean;
        changed: boolean;
        budget: boolean;
        spent: string;
    };
    hold: boolean;
    seat8: (seat: number) => Promise<{
        checks: {
            score: number;
            threshold: number;
            veto: boolean;
            mandate: string | null;
            risk: {
                median: string;
                mad: string;
                high: boolean;
                changed: boolean;
                budget: boolean;
                spent: string;
            };
            ref: string;
            previous: string | null | undefined;
            model: string;
            samples?: string[] | undefined;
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
export declare function check9(c: Config9, x: Awaited<ReturnType<typeof load9>>, seat: number, pair: Evidence[], stop: boolean, chain?: boolean): Promise<{
    index: number;
    signature: string;
    report: string;
}[]>;
export declare function audit9(n: Net, c: Config9, entry: Book, history: History, id: number, receipts: Record<string, string>, pairs: Record<number, Evidence[]>): Promise<{
    mandate: string | null;
    paid: boolean;
    previous: null;
    ledger: number;
    votes: {
        seat: number;
        stop: boolean;
        keys: number[];
        score: number;
        llm: string[];
    }[];
    samples?: string[] | undefined;
    id: number;
    ref: string;
    hash: string;
    amount: string;
    to: string;
    risk: {
        median: string;
        mad: string;
        high: boolean;
        changed: boolean;
        budget: boolean;
        spent: string;
    };
}>;
