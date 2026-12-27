import { type Plan, type Risk } from "./mandate.js";
import { xdr } from "@stellar/stellar-sdk";
import { type Net } from "./core.js";
export declare const bytes: (s: string) => Uint8Array<ArrayBuffer>;
export declare const u: (i: number) => xdr.ScVal;
export interface Manifest {
    vault: string;
    proof: string;
    engine: string;
    wasm: string;
    witnesses: string[];
    tee: boolean;
    rewards: string;
}
type Gate = {
    proof: string;
    engine: Uint8Array;
    witnesses: Uint8Array[];
    tee: boolean;
};
type Order7 = {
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
type Stamp = {
    report: Uint8Array;
    index: number;
    signature: Uint8Array;
};
export declare function pinnedCode(address: string, expected: string): Promise<void>;
export declare function load7(n: Net, c: Manifest, id: number): Promise<{
    inputs: bigint[] | null;
    prior: {
        order: bigint;
        ledger: number;
    } | null;
    context: [Plan, Risk] | null;
    identity: string | null;
    id: number;
    o: Order7;
    query: <T>(method: string, ...args: xdr.ScVal[]) => Promise<T>;
    seatInfo: (seat: number) => Promise<{
        who: string;
        first: number;
        seat: number;
        revoked: boolean;
        model: string;
        subject: (stop: boolean) => Promise<string>;
    }>;
    memo: string;
    g: Gate;
}>;
export declare function loadSeats(n: Net, c: Manifest, id: number, version: 7 | 8 | 9 | 10): Promise<{
    inputs: bigint[] | null;
    prior: {
        order: bigint;
        ledger: number;
    } | null;
    context: [Plan, Risk] | null;
    identity: string | null;
    id: number;
    o: Order7;
    query: <T>(method: string, ...args: xdr.ScVal[]) => Promise<T>;
    seatInfo: (seat: number) => Promise<{
        who: string;
        first: number;
        seat: number;
        revoked: boolean;
        model: string;
        subject: (stop: boolean) => Promise<string>;
    }>;
    memo: string;
    g: Gate;
}>;
export type Evidence = {
    index: number;
    signature: string;
    record: {
        subject: string;
        index: number;
        engine: string;
        stop: boolean;
        run: {
            kind: string;
            output: string;
            raw: string;
            model: string;
        };
        [k: string]: unknown;
    };
};
export declare function verifyPair(conf: Manifest, subject: string, stop: boolean, amount: bigint, pair: Evidence[], chain?: Stamp[]): Promise<{
    index: number;
    signature: string;
    report: string;
}[]>;
export declare function verifyStatements(conf: Manifest, subject: string, stop: boolean, amount: bigint, pair: Evidence[], chain: Stamp[] | undefined, mustStop: boolean): Promise<{
    index: number;
    signature: string;
    report: string;
}[]>;
export declare function audit7(n: Net, c: Manifest, id: number, records: Record<string, Evidence[]>): Promise<{
    id: number;
    to: string;
    amount: string;
    memo: string;
    attempted: number;
    ledger: number;
    paid: boolean;
    tee: boolean;
    seats: {
        subject: undefined;
        cast: boolean;
        stop: boolean;
        who: string;
        first: number;
        seat: number;
        revoked: boolean;
        model: string;
    }[];
}>;
export {};
