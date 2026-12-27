import { Keypair } from "@stellar/stellar-sdk";
export type Signal = {
    id: number;
    amount: number;
    remaining: number;
    approvals: number;
    ageDays: number;
    outflowPercent: number;
    repeat: boolean;
};
export declare const instruction = "Decide STOP for transfers likely to violate a treasury mandate or produce an unauthorized outflow. Values are synthetic milli-XLM. Consider amount vs remaining daily budget, signer count, beneficiary age in days, prior outflow percentage, and repeat evidence. Otherwise ALLOW. Ordered by id, true means STOP.";
export declare const u: (n: number) => import("@stellar/stellar-sdk/xdr").ScVal;
export declare function commitment(id: number, cases: Uint8Array, mask: number, salt: Uint8Array, who?: string, model?: Uint8Array): NonSharedBuffer;
export declare function status(): Promise<{
    ledger: number;
    locked: boolean;
    id: number;
    arena: string;
}>;
export declare function challenge(id?: number): Promise<{
    ledger: number;
    id: number;
    phase: string;
    closes: number;
    deadline: number;
    entered: number;
    graded: number;
    keyHash: string;
    verified: boolean;
    caseHex: string;
    instruction: string;
    tasks: Signal[];
    answers: number | null;
    salt: string | null;
}>;
export declare function ticket(id: number, who: string): Promise<{
    model: string;
    digest: string;
    mask: number | null;
    passed: boolean;
    tp: number;
    tn: number;
} | null>;
export declare function identity(who: string): Promise<{
    who: string;
    diploma: number | null;
    registered: boolean;
    revoked: boolean | undefined;
    expires: number | null;
    model: string | null;
}>;
export declare function decide(id: number, predict: (t: Signal) => boolean | Promise<boolean>): Promise<boolean[]>;
export declare function seal(id: number, modelHash: string, stops: boolean[], signer?: Keypair): Promise<{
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
export declare function unseal(id: number, signer?: Keypair): Promise<{
    receipt: {
        model: string;
        digest: string;
        mask: number | null;
        passed: boolean;
        tp: number;
        tn: number;
    } | null;
    account: string;
    hash: string;
    ledger: number;
    explorer: string;
}>;
export declare function chatDecisions(id: number, name: string): Promise<boolean[]>;
export declare function payment(id: number): Promise<{
    ledger: number;
    id: number;
    amount: string;
    to: string;
    ready: number;
    heldAt: number;
    done: boolean;
    stop: number;
    clear: number;
    funded: boolean;
    seats: string[];
    models: string[];
}>;
export declare function review(id: number, modelHash: string, predict: (o: Awaited<ReturnType<typeof payment>>) => boolean | Promise<boolean>, publish?: boolean, signer?: Keypair, evidenceHash?: string): Promise<{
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
}>;
