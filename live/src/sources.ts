import { createHash } from "node:crypto";
export interface Opening {
  label: number;
  salt: string;
  rows: string;
}
function be(x: number) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(x);
  return b;
}
export function sourceDigest(
  contract: string,
  id: number,
  index: number,
  x: Opening,
) {
  if (
    !/^C[A-Z2-7]{55}$/.test(contract) ||
    !Number.isSafeInteger(id) ||
    id < 1 ||
    id > 4294967295 ||
    ![0, 1].includes(index) ||
    !x ||
    !Number.isInteger(x.label) ||
    x.label < 0 ||
    x.label >= 1024 ||
    x.label.toString(2).split("1").length !== 6 ||
    !/^[0-9a-f]{120}$/.test(x.rows) ||
    !/^(?!0{64}$)[0-9a-f]{64}$/.test(x.salt)
  )
    throw Error("Invalid opening");
  return createHash("sha256")
    .update("IMMUNE-SOURCE-1")
    .update(contract)
    .update(be(id))
    .update(be(index))
    .update(Buffer.from(x.rows, "hex"))
    .update(be(x.label))
    .update(Buffer.from(x.salt, "hex"))
    .digest();
}
export function combine(
  contract: string,
  id: number,
  halves: Opening[],
  parts: ({ rows: string; digest: string } | null)[],
) {
  if (!Array.isArray(halves) || halves.length !== 2 || parts.length !== 2)
    throw Error("Need exactly two openings");
  for (const [j, x] of halves.entries()) {
    const part = parts[j];
    if (
      !part ||
      part.rows !== x.rows ||
      sourceDigest(contract, id, j, x).toString("hex") !== part.digest
    )
      throw Error("Author commitment mismatch");
  }
  const rows = halves[0].rows + halves[1].rows;
  if (new Set(rows.match(/.{12}/g)).size !== 20) throw Error("Repeated signal");
  return {
    rows: Buffer.from(rows, "hex"),
    mask: halves[0].label | (halves[1].label << 10),
  };
}
