import { type Net } from "./core.js";
type Claim = {
    status: string[];
    until: bigint;
    yes: number;
    no: number;
    loss: bigint;
    award: bigint;
    collected: number;
    finding: {
        credited: number;
        evidence: Uint8Array;
        replay: bigint;
        legitimate: bigint;
        offset: bigint;
        residual: bigint;
    };
};
export declare function split(total: bigint, mask: number, collected: number): {
    seat: number;
    amount: string;
    paid: boolean;
}[];
export declare function calculateLoss(f: Pick<Claim["finding"], "replay" | "legitimate" | "offset" | "residual">): bigint;
export declare function premium(n: Net, id: number): Promise<{
    network: string;
    unit: string;
    observedAt: number;
    pool: string;
    vault: string;
    id: number;
    amount: string;
    expires: number;
    heldAttempt: boolean;
    reports: ({
        checks: boolean;
        snapshot: string;
        heldIn: string;
        referenceIn: string;
        reference: string;
        held: string;
        source: string;
        trace: string;
    } | null)[];
    matched: boolean;
    ceiling: string;
    locked: string;
    free: string;
    status: string;
    until: number;
    deductions: {
        legitimate: string;
        offset: string;
        residual: string;
    } | null;
    loss: string | null;
    award: string | null;
    paid: string;
    shares: {
        account: string;
        seat: number;
        amount: string;
        paid: boolean;
    }[];
    yes: number | undefined;
    no: number | undefined;
    evidence: string | null;
    ledger: number;
}>;
export {};
