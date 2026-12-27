export interface Opening {
    label: number;
    salt: string;
    rows: string;
}
export declare function sourceDigest(contract: string, id: number, index: number, x: Opening): NonSharedBuffer;
export declare function combine(contract: string, id: number, halves: Opening[], parts: ({
    rows: string;
    digest: string;
} | null)[]): {
    rows: Buffer<ArrayBuffer>;
    mask: number;
};
