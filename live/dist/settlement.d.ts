import { premium } from "./rewards.js";
type Action = "dispute" | "close" | "collect";
type Case = Awaited<ReturnType<typeof premium>>;
export declare function validateAction(c: Case, now: number, action: Action, input?: string): void;
export declare function rewardAction(id: number, action: Action, input?: string, signer?: import("@stellar/stellar-sdk").Keypair): Promise<{
    action: Action;
    id: number;
    hash: string;
    ledger: number;
    account: string;
    paidStroops: string | null;
    recipient: string | undefined;
}>;
export {};
