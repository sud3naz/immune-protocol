import { type Net } from "./core.js";
import type { premium } from "./rewards.js";
type Trace = {
    engine: string;
    hash: string;
    result: {
        checks: boolean;
        flows: number[];
    };
};
type Audit = {
    snap: {
        network: string;
        arena: string;
        token: string;
        order: number;
        at: number;
        ledger: number;
        amount: number;
        to: string;
        before: string;
        dest: string;
        baseline: string;
        notes: string[];
    };
    traces: Trace[];
    matched: boolean;
};
export declare function verifyTraces(n: Net, data: Awaited<ReturnType<typeof premium>>, audit: Audit, notes: Record<string, unknown>[]): Promise<boolean>;
export {};
