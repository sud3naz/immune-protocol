import {
  requireCertificate,
  propose,
  verifyScope,
  argumentsFor,
} from "./dist/admission.js";
import { run, n } from "./admin.mjs";
import { Contract, xdr } from "@stellar/stellar-sdk";
import fs from "node:fs";
const data = JSON.parse(fs.readFileSync(0, "utf8"));
if (process.argv[2] === "prepare") {
  console.log(JSON.stringify(await propose(data), null, 2));
} else if (process.argv[2] === "approve" && process.argv[3] === "--confirm") {
  const p = data.nomination;
  const signed = xdr.SorobanAuthorizationEntry.fromXdr(data.entry, "base64");
  verifyScope(signed, p);
  await requireCertificate(p);
  await run(
    "admit-" + p.account,
    [new Contract(n.arena).call("promote", ...argumentsFor(p))],
    false,
    { account: p.account, signed },
  );
} else throw Error("prepare or approve --confirm");
