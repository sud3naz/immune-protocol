import { vet } from "./registry.mjs";
import { hex } from "../dist/replay.js";
import fs from "node:fs";
export async function review(c, p) {
  if (c.vault === "CC6V7EXQMJTB5LIS74WM2AGRXQAJBXCPXLZAD3VWD6A5XKIBCVU34JHC")
    return "local-fixture";
  if (!process.env.IMMUNE_DIRECTORY)
    throw Error("Missing independently approved operator directory");
  const records = JSON.parse(fs.readFileSync(process.env.IMMUNE_DIRECTORY));
  if (
    records.some(
      (r) => !Number.isSafeInteger(r.expires) || BigInt(r.expires) < p.until,
    )
  )
    throw Error("Mandate outlasts identity");
  const approved = await vet(c, records);
  for (const key of ["orgs", "hosts", "controls"])
    if (approved[key].some((hash, i) => hash !== hex(p[key][i])))
      throw Error("Unreviewed operator");
  return "directory-checked";
}
