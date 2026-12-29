import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { contextHash13, signFinding13, submit13, weightScVal13, type SignedFinding } from "./thirteen.js";
import { openGgufModel13Val, redactContext13Val as redactContext13Nova } from "./thirteen-val.js";
export { openGgufModel13Val as openGgufModel13Nova, redactContext13Nova };
export declare function verifyEvidence13Nova(context: unknown, rawOutput: unknown): {
    valid: boolean;
    decision: number;
    findingCode: number;
    confidenceBps: number;
    evidenceRoot: string;
    matchedEvidenceIds: string[];
    citedRecordId: null;
    verifiedQuote: null;
    rejectionReason: string;
} | {
    evidenceRoot: string;
    rejectionReason: null;
    decision: number;
    findingCode: number;
    confidenceBps: number;
    matchedEvidenceIds: string[];
    citedRecordId: string | null;
    verifiedQuote: string | null;
    valid: boolean;
};
export { contextHash13 as contextHash13Nova, signFinding13 as signFinding13Nova, };
export declare const WASM13_NOVA_SHA256 = "58b2ab6b0d5d345d61e757d24a7fe6100af3a93853e3d18f9034871235629b30";
export declare function wasm13Nova(): NonSharedBuffer;
type Amount = string | number | bigint;
export declare function submit13Nova(...args: Parameters<typeof submit13>): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
    archive: string[];
}>;
export declare function status13Nova(): Promise<{
    deployed: boolean;
    signer: string | null;
    signerError: string | undefined;
    wasm: string;
} | {
    data: any;
    ledger: number;
    deployed: boolean;
    vault: string;
    signer: string | null;
    signerError: string | undefined;
    wasm: string;
}>;
export declare function order13Nova(i: number): Promise<any>;
export declare function guardian13Nova(g?: string): Promise<{
    ledger: number;
    account: string;
    credential: any;
    quality_bps: any;
    eligible: boolean;
}>;
export declare const epoch13Nova: (epoch: number) => Promise<{
    data: any;
    ledger: number;
}>;
export declare const ballot13Nova: (i: number, g: string) => Promise<{
    data: any;
    ledger: number;
}>;
export declare function commitExam13Nova(epoch: number, model: string, family: string, specialty: number, stops: boolean[]): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
    archive: string[];
}>;
export declare function gradeExam13Nova(epoch: number): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
    archive: string[];
}>;
export declare function signFindingForOrder13Nova(i: number, model: string, context: unknown, rawOutput: unknown, minLedger?: number, nonce?: string | number): Promise<{
    observedLedger: number;
    verified: {
        valid: boolean;
        decision: number;
        findingCode: number;
        confidenceBps: number;
        evidenceRoot: string;
        matchedEvidenceIds: string[];
        citedRecordId: null;
        verifiedQuote: null;
        rejectionReason: string;
    } | {
        evidenceRoot: string;
        rejectionReason: null;
        decision: number;
        findingCode: number;
        confidenceBps: number;
        matchedEvidenceIds: string[];
        citedRecordId: string | null;
        verifiedQuote: string | null;
        valid: boolean;
    };
    nonce: string | number;
    sig: string;
    decision: number;
    finding_code: number;
    confidence_bps: number;
    evidence_root: string;
    guardian: string;
    model: string;
}>;
export declare function submitBundle13Nova(i: number, findings: SignedFinding[]): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
    archive: string[];
}>;
export declare function queueOrder13Nova(p: {
    vendorId: string;
    reference: string;
    payee: string;
    amount: Amount;
    contextHash: string;
    currencyHash: string;
    baselineBlocked: boolean;
    baselineHash: string;
}): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
    archive: string[];
}>;
export declare function settleOrder13Nova(i: number): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
    archive: string[];
}>;
export declare function adjudicate13Nova(i: number, wasFraud: boolean): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
    archive: string[];
}>;
export declare function recordOutcome13Nova(i: number, g: string, wasFraud: boolean): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
    archive: string[];
}>;
export declare function assess13Nova(i: number, p: {
    priorId?: number | null;
    deductions: Amount;
    evidence: string;
    lossId: string;
    contributionHash: string;
    weights: Parameters<typeof weightScVal13>[0][];
}): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
    archive: string[];
}>;
export declare function recordNoReward13Nova(i: number, contributionHash: string): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
    archive: string[];
}>;
export declare function claim13Nova(i: number): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
    archive: string[];
}>;
export declare function claimScreening13Nova(): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
    archive: string[];
}>;
export declare function veto13Nova(i: number): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    fee: string;
    receipt: any;
    explorer: string;
    archive: string[];
}>;
export declare function register13Nova(m: McpServer): void;
