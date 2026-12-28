import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { preflightRead, server } from "../dist/core.js";
import {
  status12,
  vendor12,
  orders12,
  order12,
  guardian12,
  checkRisk12,
  initIdentity12,
  vote12,
  signOrder12,
  settle12,
  claim12,
  llmDecide,
} from "../dist/twelve.js";

const help = `IMMUNE V12 · Stellar Testnet
Usage: node v12/participant.mjs [--vault C...] COMMAND [--confirm]
  help | status | init
  vendor <hex> | risk <vendorHex> <payee> <amount in stroops>
  orders [--open] | order <id> | guardian [G...]
  vote <id> <ref> | sign-ballot <id> | settle <id> | claim <id>

init, vote, sign-ballot, settle and claim require --confirm.
Set IMMUNE_V12_KEY for an absolute Testnet key path.
Voting uses IMMUNE_MODEL (credential SHA-256 of the model name).
Set IMMUNE_V12_CONTEXT to a JSON file matching the bill's context hash
to include private invoice details. Otherwise only public fields are available.`;
const digest = (x) => createHash("sha256").update(x).digest("hex");
function orderId(s) {
  if (!/^(0|[1-9]\d{0,9})$/.test(s) || Number(s) > 0xffffffff)
    throw Error("Supply a valid unsigned order id");
  return Number(s);
}
async function decide(cmd, id, ref) {
  if (cmd === "vote" && !/^[0-9a-f]{64}$/.test(ref))
    throw Error("Supply the exact 64-character invoice reference");
  const name = process.env.IMMUNE_MODEL;
  if (!name) throw Error("Set IMMUNE_MODEL before voting");
  const model = digest(name);
  const g = await guardian12();
  if (!g.credential)
    throw Error("No guardian credential. Pass the blind exam first");
  if (!g.eligible)
    throw Error(
      "Guardian is inactive, expired or below the eligibility threshold",
    );
  if (g.credential.model !== model)
    throw Error("IMMUNE_MODEL does not match the credential");
  const bill = await order12(id, g.account);
  if (bill.state !== 0) throw Error("Order is already settled or cancelled");
  if (bill.ballot) throw Error("This guardian already voted");
  if (cmd === "vote" && bill.reference !== ref)
    throw Error("Reference does not match the on-chain bill");
  if (BigInt(g.credential.valid_until) <= BigInt(bill.end))
    throw Error("Credential expires before voting ends");
  const checkDeadline = async () => {
    const latest = await preflightRead(() => server.getLatestLedger());
    if (BigInt(latest.closeTime) >= BigInt(bill.end))
      throw Error("Voting deadline has passed");
  };
  await checkDeadline();
  let invoice;
  if (process.env.IMMUNE_V12_CONTEXT) {
    const raw = readFileSync(process.env.IMMUNE_V12_CONTEXT);
    if (digest(raw) !== bill.context_hash)
      throw Error("Invoice context hash mismatch");
    invoice = JSON.parse(raw);
  } else
    console.error(
      "Only public bill fields available. No private invoice context supplied.",
    );
  const stop = (await llmDecide({ bill, invoice })) === "STOP";
  await checkDeadline();
  return cmd === "vote"
    ? { id, stop, ...(await vote12(id, model, ref, stop)) }
    : signOrder12(id, model, stop);
}
async function run() {
  const {
    values,
    positionals: [cmd, ...args],
  } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: "boolean", short: "h" },
      confirm: { type: "boolean" },
      open: { type: "boolean" },
      vault: { type: "string" },
    },
  });
  if (!cmd || cmd === "help" || values.help) return help;
  if (
    ["init", "vote", "sign-ballot", "settle", "claim"].includes(cmd) &&
    !values.confirm
  )
    throw Error("Testnet writes require --confirm");
  if (values.open && cmd !== "orders")
    throw Error("--open applies to orders only");
  if (values.vault !== undefined) {
    if (!values.vault) throw Error("Supply a vault address after --vault");
    process.env.IMMUNE_V12_VAULT = values.vault;
  }
  const [a, b, c] = args;
  const counts = {
    init: 0,
    status: 0,
    vendor: 1,
    orders: 0,
    order: 1,
    guardian: a ? 1 : 0,
    risk: 3,
    vote: 2,
    "sign-ballot": 1,
    settle: 1,
    claim: 1,
  };
  if (!Object.hasOwn(counts, cmd)) throw Error("Unknown command. Use --help");
  if (args.length !== counts[cmd])
    throw Error(
      "Usage: " +
        help
          .split("\n")
          .flatMap((line) => line.trim().split(" | "))
          .find((s) => s.split(" ")[0] === cmd),
    );
  switch (cmd) {
    case "init":
      return initIdentity12();
    case "status":
      return status12(true);
    case "vendor":
      return vendor12(a);
    case "orders":
      return orders12(10, values.open);
    case "order":
      return order12(orderId(a));
    case "guardian":
      return guardian12(a);
    case "risk":
      return checkRisk12(a, b, c);
    case "vote":
    case "sign-ballot":
      return decide(cmd, orderId(a), b);
    case "settle":
      return settle12(orderId(a));
    case "claim":
      return claim12(orderId(a));
  }
}
try {
  const result = await run();
  console.log(
    typeof result === "string" ? result : JSON.stringify(result, null, 2),
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
