import { Keypair, xdr } from "@stellar/stellar-sdk";
export declare function submit11(key: Keypair, op: xdr.Operation, feeLimit?: number, feePayer?: Keypair): Promise<{
    account: string;
    feeSource: string;
    hash: string;
    ledger: number;
    receipt: any;
    fee: string;
    explorer: string;
}>;
