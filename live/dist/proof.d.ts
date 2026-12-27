import type { Signal } from "./arena.js";
export declare function modelId(w: number[]): string;
export declare function infer(w: number[], x: Signal): boolean;
export declare function pinned(first: number, account: string): Promise<{
    weights: number[];
    model: string;
} | null>;
export declare function bind(first: number, w: number[], signer?: import("@stellar/stellar-sdk").Keypair): Promise<{
    already: boolean;
    account: string;
    model: string;
    hash?: undefined;
    ledger?: undefined;
} | {
    account: string;
    model: string;
    hash: string;
    ledger: number;
    already?: undefined;
}>;
export declare function runPinned(first: number, id: number, signer?: import("@stellar/stellar-sdk").Keypair): Promise<{
    account: string;
    digest: string;
    already: boolean;
} | {
    digest: string;
    account: string;
    hash: string;
    ledger: number;
    receipt: any;
    explorer: string;
    already?: undefined;
}>;
export declare function source(id: number, index: number): Promise<{
    rows: string;
    digest: string;
    label: number | null;
    salt: string | null;
} | null>;
export declare function certificate(first: number, account: string): Promise<{
    model: string;
    issued: number;
    first: number;
    last: number;
    masks: number[];
} | null>;
export declare function certify(first: number, signer?: import("@stellar/stellar-sdk").Keypair): Promise<{
    account: string;
    hash: string | undefined;
    certificate: {
        model: string;
        issued: number;
        first: number;
        last: number;
        masks: number[];
    };
}>;
export declare function reviewLimit(first: number, id: number, publish?: boolean, signer?: import("@stellar/stellar-sdk").Keypair): Promise<{
    evidence: {
        version: number;
        arena: string;
        proof: string;
        first: number;
        model: string;
        who: string;
        id: number;
        to: string;
        ready: number;
        baseline: string;
        projection: string;
        signal: {
            id: number;
            amount: number;
            remaining: number;
            approvals: number;
            ageDays: number;
            outflowPercent: number;
            repeat: boolean;
        };
        stop: boolean;
    };
    digest: string;
    vote: {
        id: number;
        seat: number;
        stop: boolean;
        hash?: undefined;
        ledger?: undefined;
    } | {
        id: number;
        seat: number;
        stop: boolean;
        hash: string;
        ledger: number;
    };
}>;
