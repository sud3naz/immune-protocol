// Private demo operator CLI. Keys stay on this machine, never in the public kit.
import { Contract, Keypair, nativeToScVal as v } from "@stellar/stellar-sdk";
import { readFileSync, lstatSync } from "node:fs";
import { homedir } from "node:os";
import { cfg, query } from "../dist/eleven.js";
import { u, pinnedCode } from "../dist/seven.js";
import { templates } from "../dist/notes11.js";
import { submit11 } from "../dist/tx11.js";
import { sha } from "../v7/engine.mjs";
const [action, ...args] = process.argv.slice(2);
if (args.pop() !== "--confirm")
  throw Error("Only Testnet. Review the request and add --confirm");
const num = (x) => {
  if (!/^(0|[1-9]\d{0,9})$/.test(x) || Number(x) > 4294967295)
    throw Error("Invalid integer");
  return Number(x);
};
const bytes = (x) => v(Buffer.from(x, "hex"));
const amount = (x) => v(BigInt(x), { type: "i128" });
const role = action === "assess" ? "book" : "owner";
const file =
  homedir() + "/.immune-v11/" + (role === "book" ? "book" : "sponsor") + ".key";
const f = lstatSync(file);
if (!f.isFile() || f.mode & 0o077)
  throw Error("Private regular Testnet key required");
const key = Keypair.fromSecret(readFileSync(file, "utf8").trim());
if (key.publicKey() !== cfg[role]) throw Error("Wrong operator");
await pinnedCode(cfg.vault, cfg.wasm);
let fields;
if (action === "queue" && args.length === 3) {
  const [ref, stroops, index] = args;
  if (
    !/^[a-z0-9-]{8,64}$/i.test(ref) ||
    !templates[num(index)] ||
    num(stroops) < 1 ||
    num(stroops) > 1000000
  )
    throw Error("Use synthetic reference, 1..1000000 stroops, note 0..7");
  const reference = sha(ref);
  console.log({ reference, note: templates[num(index)], payee: cfg.payee });
  fields = [bytes(reference), amount(stroops), u(num(index))];
} else if (["settle", "veto"].includes(action) && args.length === 1) {
  fields = [u(num(args[0]))];
} else if (action === "assess" && args.length === 1) {
  const raw = readFileSync(args[0]),
    r = JSON.parse(raw);
  const id = num(String(r.id)),
    original = num(String(r.original));
  const [{ data: b }, { data: p }] = await Promise.all([
    query("order", u(id)),
    query("order", u(original)),
  ]);
  if (
    r.vault !== cfg.vault ||
    r.payee !== cfg.payee ||
    r.confirmDuplicate !== true ||
    r.reference !== Buffer.from(b.reference).toString("hex") ||
    r.paidReference !== Buffer.from(p.reference).toString("hex") ||
    String(b.amount) !== r.amount ||
    !r.evidenceId
  )
    throw Error("Report does not match the two orders");
  console.log({ evidence: sha(raw) });
  fields = [
    u(id),
    u(original),
    amount(num(String(r.deductions))),
    bytes(sha(raw)),
  ];
} else
  throw Error(
    "Use queue REFERENCE STROOPS NOTE_INDEX | settle ID | assess REPORT.json | veto ID",
  );
console.log(
  await submit11(key, new Contract(cfg.vault).call(action, ...fields), 500000),
);
