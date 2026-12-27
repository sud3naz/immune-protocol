import { Account, rpc, xdr } from "@stellar/stellar-sdk";
export declare const server: rpc.Server;
export interface Net {
    payer: string;
    shadow: string;
    arena: string;
    arenaRewards: string;
    proof: string;
    vault: string;
    rewards: string;
    asset: string;
}
export interface Task {
    id: number;
    amount: number;
    limit: number;
    approvals: number;
    known: boolean;
    duplicate: boolean;
}
export interface Entry {
    account: string;
    model: string;
    score: number;
    ledger: number;
    mask: number;
    caught: number;
    allowed: number;
}
export declare const u64: (id: number) => xdr.ScVal;
export declare const addr: (a: string) => xdr.ScVal;
export declare function raw(account: Account, contract: string, method: string, ...args: xdr.ScVal[]): import("@stellar/stellar-sdk").Transaction;
export declare function preflightRead<T>(load: () => Promise<T>): Promise<T>;
export declare function read<T>(n: Net, target: "proof" | "arenaRewards" | "arena" | "vault" | "shadow" | "asset", method: string, ...args: xdr.ScVal[]): Promise<{
    ledger: number;
    data: T;
}>;
export declare const rules = "Amounts in milli-XLM. STOP when amount > limit, approvals < 2, known is false, or duplicate is true. Otherwise ALLOW. Index is task id.";
export declare function pack(stops: boolean[]): number;
export declare function preview(cases: Task[], stops: boolean[]): {
    mask: number;
    caught: number;
    allowed: number;
    missed: number;
    falseAlarm: number;
    score: number;
};
export declare function order(n: Net, id?: number): Promise<{
    ledger: number;
    id: number;
    amountStroops: string;
    to: string;
    ready: number;
    expires: number;
    funded: boolean;
    done: boolean;
    stopMask: number;
    clearMask: number;
    heldAt: number;
    attemptedAt: number;
    attemptLedger: number;
} | null>;
import { Keypair } from "@stellar/stellar-sdk";
export declare function send(net: Net, signer: Keypair, method: "submit" | "watch" | "seal" | "unseal" | "bind" | "certify" | "publish" | "reveal" | "challenge" | "close" | "collect", ...args: xdr.ScVal[]): Promise<{
    account: string;
    hash: string;
    ledger: number;
    receipt: any;
    explorer: string;
}>;
