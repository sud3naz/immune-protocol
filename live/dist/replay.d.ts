import { type Net } from "./core.js";
export declare const hex: (b: Uint8Array) => string;
export declare function digest(...pieces: Uint8Array[]): Promise<string>;
export declare function count(mask: number): number;
export declare function replay(weights: number[], rows: Uint8Array): {
    amount: number;
    remaining: number;
    approvals: number;
    age: number;
    outflow: number;
    repeat: number;
    score: number;
    stop: boolean;
}[];
export declare function verifyExams(n: Net, first: number, who: string): Promise<{
    ledger: number;
    authors: string[];
    model: string;
    weights: number[];
    rounds: {
        id: number;
        mask: number;
        truth: number;
        rows: Uint8Array<ArrayBufferLike>;
        correct: number;
    }[];
}>;
export declare function verifyLimitVote(n: Net, who: string, model: string, id: number, note: Record<string, unknown>): Promise<{
    seat: number;
    amount: string;
    score: number;
    threshold: number;
    stops: number;
    graduated: number;
}>;
export declare function verifyBytecode(n: Net): Promise<{
    target: "proof" | "arenaRewards" | "arena";
    address: string;
    hash: string;
    liveUntil: number | undefined;
}[]>;
/** A local practice run uses the published answer key, never the trial participant's votes. */
export declare function practice(weights: number[], rounds: {
    id: number;
    rows: Uint8Array;
    truth: number;
}[]): {
    id: number;
    risk: number;
    safe: number;
    pass: boolean;
}[];
