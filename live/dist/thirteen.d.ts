import { Keypair, xdr } from "@stellar/stellar-sdk";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { clean12 as clean13, testnet12 as testnet13, fundIdentity12 as fundIdentity13, submit12 as submit13 } from "./twelve.js";
export { clean13, testnet13, fundIdentity13, submit13 };
import { z } from "zod";
export declare function epochAnswerHash13(vault: string, epochId: number, answersHex: string, saltHex: string): string;
export declare function examCommitHash13(vault: string, g: string, epochId: number, modelHex: string, familyHex: string, specialty: number, answersHex: string, saltHex: string): string;
declare const signed: z.ZodObject<{
    nonce: z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>;
    sig: z.ZodString;
    decision: z.ZodNumber;
    finding_code: z.ZodNumber;
    confidence_bps: z.ZodNumber;
    evidence_root: z.ZodString;
    guardian: z.ZodString;
    model: z.ZodString;
}, z.core.$strip>;
export type SignedFinding = z.infer<typeof signed>;
export declare function findingPayloadXdr13(vault: string, id: number, reference: string, contextHash: string, guardian: string, model: string, decision: number, finding_code: number, confidence_bps: number, evidence_root: string, nonce: string | number | bigint): Buffer<ArrayBuffer>;
type Params = Omit<SignedFinding, "guardian" | "nonce" | "sig"> & {
    vault: string;
    id: number;
    reference: string;
    contextHash: string;
    nonce?: number | string | bigint;
};
export declare function signFinding13(keypair: Keypair, p: Params): SignedFinding;
export declare function findingScVal13(input: SignedFinding): xdr.ScValMap;
export declare function weightScVal13({ guardian, weight_bps, }: {
    guardian: string;
    weight_bps: number;
}): xdr.ScValMap;
export declare function canonicalJSON(value: unknown): string;
export declare const contextHash13: (value: unknown) => string;
declare const envelope: z.ZodObject<{
    vendorToken: z.ZodString;
    entityToken: z.ZodString;
    currency: z.ZodString;
    amount: z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>;
    service: z.ZodString;
    period: z.ZodString;
    priorPaid: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        amount: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
        service: z.ZodOptional<z.ZodString>;
        period: z.ZodOptional<z.ZodString>;
        currency: z.ZodOptional<z.ZodString>;
        status: z.ZodOptional<z.ZodString>;
        kind: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
    creditNotes: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        amount: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
        service: z.ZodOptional<z.ZodString>;
        period: z.ZodOptional<z.ZodString>;
        currency: z.ZodOptional<z.ZodString>;
        status: z.ZodOptional<z.ZodString>;
        kind: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
    po: z.ZodNullable<z.ZodObject<{
        id: z.ZodOptional<z.ZodString>;
        currency: z.ZodOptional<z.ZodString>;
        limit: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
        applied: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
        approved: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>>;
    message: z.ZodString;
}, z.core.$strip>;
export type RedactedEnvelope = z.infer<typeof envelope>;
/** Build a fresh allowlist at every level, including nested payment and PO records. */
export declare function redactContext13(input: unknown): RedactedEnvelope;
export declare function verifyFinding13(context: RedactedEnvelope, output: unknown): {
    decision: number;
    evidence_root: string;
    hallucinationRejected: boolean;
    rejected: boolean;
    action: "STOP" | "ALLOW" | "REVIEW" | "ABSTAIN";
    finding_code: number;
    related_record: string;
    evidence_fields: string[];
    confidence_bps: number;
    context_hash: string;
};
export declare function verifyResponse13(ctx: RedactedEnvelope, raw: string): {
    decision: number;
    evidence_root: string;
    hallucinationRejected: boolean;
    rejected: boolean;
    action: "STOP" | "ALLOW" | "REVIEW" | "ABSTAIN";
    finding_code: number;
    related_record: string;
    evidence_fields: string[];
    confidence_bps: number;
    context_hash: string;
};
export declare function openGguf13(modelPath: string): Promise<{
    generate(input: string): Promise<string>;
    dispose(): Promise<void>;
}>;
type ModelOptions = {
    model?: string;
    base?: string;
    token?: string;
    modelPath?: string;
    engine?: Awaited<ReturnType<typeof openGguf13>>;
};
export declare function localLlmDecide13(context: unknown, opts?: ModelOptions): Promise<{
    raw: string;
    latencyMs: number;
    verified: {
        decision: number;
        evidence_root: string;
        hallucinationRejected: boolean;
        rejected: boolean;
        action: "STOP" | "ALLOW" | "REVIEW" | "ABSTAIN";
        finding_code: number;
        related_record: string;
        evidence_fields: string[];
        confidence_bps: number;
        context_hash: string;
    };
}>;
export declare const wasm13: () => NonSharedBuffer;
export declare function loadConfig13(): {
    deployed: false;
    vault?: undefined;
    wasm?: undefined;
} | {
    deployed: true;
    vault: string;
    wasm: string;
};
export declare function initIdentity13(): Promise<{
    network: string;
    account: string;
}>;
export declare function query13(method: string, ...args: xdr.ScVal[]): Promise<{
    data: any;
    ledger: number;
}>;
export declare function send13(key: Keypair, method: string, ...args: xdr.ScVal[]): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
}>;
export declare function status13(includeSigner?: boolean): Promise<{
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
export declare function vendor13(vendorId: string): Promise<{
    data: any;
    ledger: number;
}>;
export declare function epoch13(epochId: number): Promise<{
    data: any;
    ledger: number;
}>;
export declare function checkRisk13(vendorId: string, payee: string, amount: number | string | bigint, currencyHash: string): Promise<{
    data: any;
    ledger: number;
}>;
export declare function order13(i: number, g?: string): Promise<any>;
export declare function orders13(limit?: number, onlyOpen?: boolean): Promise<{
    ledger: number;
    orders: any[];
}>;
export declare function guardian13(g?: string): Promise<{
    ledger: number;
    account: string;
    credential: any;
    quality_bps: any;
    eligible: boolean;
}>;
export declare function commitExam13(epoch: number, model: string, family: string, specialty: number, stops: boolean[]): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
}>;
export declare function gradeExam13(epoch: number, g?: string): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
}>;
export declare function submitFinding13(i: number, model: string, context: unknown, proposal: unknown): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
}>;
export declare function signOrder13(i: number, model: string, context: unknown, proposal: unknown, nonce?: string | number): Promise<{
    nonce: string | number;
    sig: string;
    decision: number;
    finding_code: number;
    confidence_bps: number;
    evidence_root: string;
    guardian: string;
    model: string;
}>;
export declare function submitBundle13(i: number, findings: SignedFinding[]): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
}>;
export declare function settle13(i: number): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
}>;
export declare function claim13(i: number, g?: string): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
}>;
export declare function claimScreening13(g?: string): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
}>;
export declare function register13(m: McpServer): void;
