import { type Net } from "./core.js";
import { type Manifest } from "./seven.js";
export declare const wasm9 = "d3b18e83cc2928d506528b612d34aa1aedcad0d99640f625c2c7900f0b04805a";
export declare const wasm10 = "6eea1bf2dc54f37d24d7700a5e6839e14e6a828f365e053c6414bdb4894971d0";
export type Plan = {
    recipient: string;
    samples: bigint[];
    transaction: Uint8Array;
    ledger: number;
    until: bigint;
    orgs: Uint8Array[];
    controls: Uint8Array[];
    hosts: Uint8Array[];
};
export type Risk = {
    median: bigint;
    mad: bigint;
    high: boolean;
    changed: boolean;
    spent: bigint;
    budget: boolean;
};
export type History = {
    hash: string;
    ledger: number;
    source: string;
    to: string;
    entries: number[];
    envelope: string;
};
export type Config9 = Manifest & {
    books: string[];
};
export declare function behavior(p: Plan, to: string, amount: bigint, spent: bigint): Risk;
export declare function planValue(p: Plan): import("@stellar/stellar-sdk/xdr").ScVal;
export declare function joinHash(n: Net, c: Config9, p: Plan): Promise<string>;
export declare function verifyHistory(n: Net, p: Plan, h: History): void;
export declare function historyLive(n: Net, p: Plan, h: History): Promise<void>;
export declare function rolling(plan: Plan, samples: bigint[], to: string, amount: bigint, spent: bigint): {
    high: boolean;
    budget: boolean;
    median: bigint;
    mad: bigint;
    changed: boolean;
    spent: bigint;
};
