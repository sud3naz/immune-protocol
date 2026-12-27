import { vault } from "./sdk.js";
export declare function predict(order: NonNullable<Awaited<ReturnType<typeof vault>>>): boolean;
export declare function observe(id: number, model?: (o: Parameters<typeof predict>[0]) => boolean | Promise<boolean>, publish?: boolean): Promise<{
    id: number;
    stop: boolean;
    receipt: {
        account: string;
        hash: string;
        ledger: number;
        receipt: any;
        explorer: string;
    } | null;
}>;
