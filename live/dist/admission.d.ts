import { Keypair, xdr } from "@stellar/stellar-sdk";
export declare function requireCertificate(p: Nomination): Promise<void>;
export interface Nomination {
    account: string;
    model: string;
    operator: string;
    family: number;
    flow: boolean;
    expires: number;
    round: number;
}
export declare function argumentsFor(p: Nomination): xdr.ScVal[];
export declare function verifyScope(entry: xdr.SorobanAuthorizationEntry, p: Nomination): void;
export declare function propose(p: Nomination): Promise<{
    nomination: Nomination;
    entry: string;
}>;
export declare function consent(request: {
    nomination: Nomination;
    entry: string;
}, signer?: Keypair): Promise<{
    nomination: Nomination;
    entry: string;
}>;
