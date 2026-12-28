import { xdr } from "@stellar/stellar-sdk";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
export declare const cfg: any;
export declare function sealHash(g: string, attempt: number, model: string, answers: string, salt: string): string;
export declare const query: (method: string, ...args: xdr.ScVal[]) => Promise<{
    ledger: number;
    data: any;
}>;
export declare function paper(g: string): Promise<any>;
export declare function register11(m: McpServer): void;
