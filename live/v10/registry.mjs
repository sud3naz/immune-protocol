// Local registrar utility. The registrar supplies reviewed domains and custody
// boundaries. Never expose it as an HTTP, MCP or untrusted URL fetching tool.
import { sha } from "../v7/engine.mjs";
import { Keypair } from "@stellar/stellar-sdk";
import { bytes } from "../dist/seven.js";
const root = "https://api.gleif.org/api/v1/lei-records/";
async function get(url) {
  const r = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(9000),
  });
  if (!r.ok) throw Error("Identity service unavailable");
  return r.json();
}
function valid(item) {
  if (
    !/^[A-Z0-9]{18}[0-9]{2}$/.test(item?.id) ||
    item.attributes.entity.status !== "ACTIVE" ||
    item.attributes.registration.status !== "ISSUED"
  )
    throw Error("Manual review required for inactive or incomplete LEI");
  return item.id;
}
export async function parent(lei, read = get) {
  if (!/^[A-Z0-9]{18}[0-9]{2}$/.test(lei)) throw Error("Invalid LEI");
  const item = (await read(root + lei)).data;
  if (
    valid(item) !== lei ||
    item.relationships?.["ultimate-parent"]?.links?.["lei-record"] !==
      root + lei + "/ultimate-parent"
  )
    throw Error("Manual review required for unreported ultimate parent");
  return valid((await read(root + lei + "/ultimate-parent")).data);
}
export function checkGroups(rows) {
  if (rows.length !== 3) throw Error("Need three operator records");
  for (const field of ["lei", "group", "custody", "key", "domain"]) {
    const values = rows.map((r) => r[field]);
    if (
      new Set(values).size !== 3 ||
      values.some((x) => typeof x !== "string" || x.trim() !== x || !x)
    )
      throw Error("Missing or shared " + field);
  }
  for (const r of rows)
    if (rows.some((o) => o !== r && o.group === r.lei))
      throw Error("Control relationship");
  const hash = (k) => rows.map((r) => sha("IMMUNE10/" + k + "/" + r[k]));
  return { orgs: hash("lei"), controls: hash("group"), hosts: hash("custody") };
}
export function challenge(c, r) {
  return sha(
    JSON.stringify([
      "IMMUNE10-OPERATOR",
      c.vault,
      r.lei,
      r.domain,
      r.custody,
      r.key,
      r.expires,
    ]),
  );
}
export async function vet(c, records, read = get) {
  if (records.length !== 3) throw Error("Expect three reviewed records");
  const now = Math.floor(Date.now() / 1000);
  const rows = [];
  for (const [i, r] of records.entries()) {
    if (
      !/^(?:[a-z0-9][a-z0-9-]{0,61}\.)+[a-z]{2,63}$/.test(r.domain) ||
      !/^([a-z0-9-]{3,64})$/.test(r.custody) ||
      r.key !== c.witnesses[i] ||
      !Number.isSafeInteger(r.expires) ||
      r.expires <= now ||
      r.expires > now + 604800
    )
      throw Error("Check operator profile");
    const group = await parent(r.lei, read);
    const proof = await read(
      "https://" + r.domain + "/immune-operator-v10.json",
    );
    const hash = challenge(c, r);
    if (
      proof.hash !== hash ||
      !Keypair.fromPublicKey(r.key).verify(bytes(hash), bytes(proof.signature))
    )
      throw Error("Domain proof mismatch");
    rows.push({ ...r, group });
  }
  return checkGroups(rows);
}
