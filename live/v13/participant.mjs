import { createHash } from "node:crypto";
import { createReadStream, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import {
  status13,
  vendor13,
  orders13,
  order13,
  guardian13,
  checkRisk13,
  initIdentity13,
  redactContext13,
  contextHash13,
  claimScreening13,
  signOrder13,
  settle13,
  claim13,
  localLlmDecide13,
} from "../dist/thirteen.js";

const help = `IMMUNE V13 · Stellar Testnet
Usage: node v13/participant.mjs [--vault C...] COMMAND [--confirm]
  help | status | init
  vendor <hex> | risk <vendorHex> <payee> <stroops> <currencyHex>
  orders [--open] | order <id> | guardian [G...]
  sign-finding <id> | settle <id> | claim <id> | claim-screening [G...]

init, sign-finding, settle, claim and claim-screening require --confirm.
Use an absolute IMMUNE_V13_KEY path for a private Testnet identity.
For sign-finding set IMMUNE_V13_CONTEXT to an invoice JSON file and
IMMUNE_MODEL to a local GGUF path or an API model name (IMMUNE_BASE).
Only the redacted invoice goes to the model.`;
function orderId(s) {
  if (!/^(0|[1-9]\d{0,9})$/.test(s) || Number(s) > 0xffffffff)
    throw Error("Supply a valid unsigned order id");
  return Number(s);
}

async function decide(id) {
  const path = process.env.IMMUNE_V13_CONTEXT,
    name = process.env.IMMUNE_MODEL;
  if (!name || !path)
    throw Error("Set IMMUNE_MODEL and IMMUNE_V13_CONTEXT before signing");
  const ctx = redactContext13(JSON.parse(readFileSync(path, "utf8")));
  const hash = createHash("sha256");
  if (name.endsWith(".gguf")) {
    for await (const chunk of createReadStream(name)) hash.update(chunk);
  } else hash.update(name);
  const model = hash.digest("hex");
  const guardian = await guardian13();
  if (!guardian.eligible || guardian.credential.model !== model)
    throw Error("Pass the blind exam with this model before signing");
  const bill = await order13(id, guardian.account);
  if (bill.state !== 0 || bill.ballot)
    throw Error("Order closed or already voted");
  if (contextHash13(ctx) !== bill.context_hash)
    throw Error("Redacted invoice context does not match this order");
  const { verified } = await localLlmDecide13(ctx);
  if (verified.rejected)
    throw Error(
      "Model output failed evidence verification. Inspect the invoice and cited record",
    );
  return signOrder13(id, model, ctx, verified);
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
    ["init", "claim-screening", "sign-finding", "settle", "claim"].includes(
      cmd,
    ) &&
    !values.confirm
  )
    throw Error("Testnet writes require --confirm");
  if (values.open && cmd !== "orders")
    throw Error("--open applies to orders only");
  if (values.vault !== undefined) {
    if (!values.vault) throw Error("Supply a vault address after --vault");
    process.env.IMMUNE_V13_VAULT = values.vault;
  }
  const [a, b, c, d] = args;
  const counts = {
    init: 0,
    status: 0,
    vendor: 1,
    orders: 0,
    order: 1,
    guardian: a ? 1 : 0,
    risk: 4,
    "claim-screening": a ? 1 : 0,
    "sign-finding": 1,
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
      return initIdentity13();
    case "status":
      return status13(true);
    case "vendor":
      return vendor13(a);
    case "orders":
      return orders13(10, values.open);
    case "order":
      return order13(orderId(a));
    case "guardian":
      return guardian13(a);
    case "risk":
      return checkRisk13(a, b, c, d);
    case "claim-screening":
      return claimScreening13(a);
    case "sign-finding":
      return decide(orderId(a));
    case "settle":
      return settle13(orderId(a));
    case "claim":
      return claim13(orderId(a));
  }
}
try {
  const result = await run();
  console.log(
    typeof result === "string" ? result : JSON.stringify(result, null, 2),
  );
} catch (error) {
  console.error(
    error.message === "Key not initialized"
      ? "Key not initialized. Run node v13/participant.mjs init --confirm first."
      : error.message,
  );
  process.exitCode = 1;
}
