import { Keypair, xdr } from "@stellar/stellar-sdk";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
declare const ballot: z.ZodObject<{
    guardian: z.ZodString;
    model: z.ZodString;
    nonce: z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>;
    stop: z.ZodBoolean;
    sig: z.ZodString;
}, z.core.$strip>;
type SignedBallot = z.infer<typeof ballot>;
export declare function epochAnswerHash(vault: string, epochId: number, answersHex: string, saltHex: string): string;
export declare function examCommitHash(vault: string, g: string, epochId: number, modelHex: string, familyHex: string, answersHex: string, saltHex: string): string;
export declare function ballotPayloadXdr(vault: string, id: number, referenceHex: string, contextHashHex: string, guardianAddr: string, modelHex: string, stop: boolean, nonce: number | string | bigint): Buffer<ArrayBuffer>;
type BallotParams = {
    vault: string;
    id: number;
    stop: boolean;
    nonce?: number | string | bigint;
    reference?: string;
    referenceHex?: string;
    contextHash?: string;
    contextHashHex?: string;
    model?: string;
    modelHex?: string;
};
export declare function signBallot12(keypair: Keypair, p: BallotParams): {
    guardian: string;
    model: string;
    stop: boolean;
    nonce: string;
    sig: string;
};
export declare function ballotScVal(b: SignedBallot): xdr.ScValMap;
export declare function clean12(x: any): any;
export declare function parseDecision(raw: string): "STOP" | "ALLOW";
export declare function llmDecide(contextObj: unknown, opts?: {
    model?: string;
    base?: string;
    baseUrl?: string;
    token?: string;
}): Promise<"STOP" | "ALLOW">;
export declare const wasm12: () => NonSharedBuffer;
export declare function loadConfig(): {
    deployed: false;
    vault?: undefined;
    wasm?: undefined;
} | {
    deployed: true;
    vault: string;
    wasm: string;
};
export declare function testnet12(): Promise<void>;
export declare function fundIdentity12(g: string): Promise<void>;
export declare function initIdentity12(): Promise<{
    network: string;
    account: string;
}>;
export declare function submit12(key: Keypair, op: xdr.Operation, feeLimit?: number, feePayer?: Keypair): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
    archive: string[];
}>;
export declare function query12(method: string, ...args: xdr.ScVal[]): Promise<{
    data: any;
    ledger: number;
}>;
export declare function send12(key: Keypair, method: string, ...args: xdr.ScVal[]): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
}>;
export declare function status12(includeSigner?: boolean): Promise<{
    signer: string | null;
    signerError: string | undefined;
    deployed: false;
    vault?: undefined;
    wasm?: undefined;
} | {
    signer: string | null;
    signerError: string | undefined;
    deployed: true;
    vault: string;
    wasm: string;
}>;
export declare function vendor12(vendorId: string): Promise<{
    data: any;
    ledger: number;
}>;
export declare function epoch12(epochId: number): Promise<{
    data: any;
    ledger: number;
}>;
export declare function checkRisk12(vendorId: string, payee: string, amount: number | string | bigint): Promise<{
    data: any;
    ledger: number;
}>;
export declare function order12(i: number, g?: string): Promise<any>;
export declare function orders12(limit?: number, onlyOpen?: boolean): Promise<{
    ledger: number;
    orders: any[];
}>;
export declare function guardian12(g?: string): Promise<{
    ledger: number;
    account: string;
    credential: any;
    quality_bps: any;
    eligible: boolean;
}>;
export declare function commitExam12(epoch: number, model: string, family: string, stops: boolean[]): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
}>;
export declare function gradeExam12(epoch: number, g?: string): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
}>;
export declare function vote12(i: number, model: string, reference: string, stop: boolean): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
}>;
export declare function signOrder12(i: number, model: string, stop: boolean, nonce?: number | string): Promise<{
    guardian: string;
    model: string;
    stop: boolean;
    nonce: string;
    sig: string;
}>;
export declare function submitBundle12(i: number, ballots: SignedBallot[]): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
}>;
export declare function settle12(i: number): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
}>;
export declare function claim12(i: number, g?: string): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
}>;
export declare function register12(m: McpServer): void;
export {};
