export type Book = {
    supplier: string;
    invoice: string;
    nonce: string;
    to: string;
    amount: string;
    until: number;
    asset: string;
};
export declare function journal(vault: string, b: Book): Promise<{
    ref: string;
    message: Uint8Array<ArrayBufferLike>;
}>;
export type Bill = {
    to: string;
    amount: bigint;
    until: bigint;
    signatures: Uint8Array[];
};
export type Claim = {
    order: bigint;
    ledger: number;
};
export declare function reconcile(c: {
    books: string[];
    vault: string;
}, input: Book, bill: Bill, asset: string, reference: string): Promise<string>;
export declare function confirm(hash: string, claim: Claim, vault: string, b: Book, expected?: boolean): Promise<string>;
import { xdr } from "@stellar/stellar-sdk";
export declare function checkEnvelope(hash: string, claim: Claim, vault: string, b: Book, expected: boolean, envelope: string, meta: xdr.TransactionMeta): string;
