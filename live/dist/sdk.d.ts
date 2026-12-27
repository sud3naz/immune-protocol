import { Keypair } from "@stellar/stellar-sdk";
import { preview, rules, type Net, type Task, type Entry } from "./core.js";
export { rules, preview, type Task, type Entry };
export declare const net: Net;
export declare const tasks: () => Promise<Task[]>;
export declare const board: () => Promise<{
    ledger: number;
    data: Entry[];
}>;
export declare const vault: (id?: number) => Promise<{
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
export declare const result: (pub: string) => Promise<{
    ledger: number;
    data: Entry | null;
}>;
export declare const opinion: (pub: string, id: number) => Promise<{
    ledger: number;
    data: [boolean, number] | null;
}>;
export declare function local(): Keypair;
export declare function init(): Promise<{
    network: string;
    account: string;
}>;
export declare function evaluate(predict: (task: Task) => Promise<boolean> | boolean): Promise<{
    mask: number;
    caught: number;
    allowed: number;
    missed: number;
    falseAlarm: number;
    score: number;
    decisions: boolean[];
}>;
export declare function chat(name: string, base?: string, token?: string): Promise<{
    mask: number;
    caught: number;
    allowed: number;
    missed: number;
    falseAlarm: number;
    score: number;
    decisions: boolean[];
}>;
export declare function chatBatch(name: string, batch: unknown[], prompt: string, base?: string, token?: string): Promise<boolean[]>;
export declare function submit(model: string, stops: boolean[], signer?: Keypair): Promise<{
    account: string;
    hash: string;
    ledger: number;
    receipt: any;
    explorer: string;
}>;
export declare function watch(id: number, stop: boolean, signer?: Keypair): Promise<{
    account: string;
    hash: string;
    ledger: number;
    receipt: any;
    explorer: string;
}>;
