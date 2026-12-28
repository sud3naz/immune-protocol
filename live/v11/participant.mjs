import { Keypair, Networks } from "@stellar/stellar-sdk";
import { homedir } from "node:os";
import fs from "node:fs";
import { client } from "./client.mjs";
import { server } from "../dist/core.js";
import { parse, template, sha, weights } from "../v7/engine.mjs";
import { qwen } from "./qwen.mjs";
const [cmd, ...args] = process.argv.slice(2);
const root = homedir() + "/.immune-v11";
const key = process.env.IMMUNE_V11_KEY || root + "/participant.key";
const gguf = process.env.IMMUNE_QWEN_GGUF;
const name = process.env.IMMUNE_MODEL;
const model = gguf
  ? weights
  : name
    ? sha(JSON.stringify(["immune11", name, template]))
    : null;
let llm, api;
const print = (x) => console.log(JSON.stringify(x));
const confirm = args.includes("--confirm");
const id = () => {
  if (!/^(0|[1-9][0-9]{0,9})$/.test(args[0])) throw Error("Supply order id");
  return Number(args[0]);
};
async function decide(note) {
  if (!model) throw Error("Set IMMUNE_MODEL or IMMUNE_QWEN_GGUF");
  if (gguf) {
    llm ??= await qwen(gguf);
    return llm.predict(note);
  }
  const base = process.env.IMMUNE_BASE || "http://127.0.0.1:11434/v1";
  const url = new URL(base.replace(/\/$/, "") + "/chat/completions");
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !(
      url.protocol === "https:" ||
      (url.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    )
  )
    throw Error("Use HTTPS or loopback");
  const token = process.env.IMMUNE_MODEL_TOKEN;
  const res = await fetch(url, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify({
      model: name,
      temperature: 0,
      messages: [
        { role: "system", content: template },
        { role: "user", content: JSON.stringify(note) },
      ],
    }),
  });
  if (!res.ok) throw Error("Model HTTP " + res.status);
  return parse((await res.json()).choices[0].message.content) === "STOP";
}
async function run() {
  if (
    !["init", "status", "paper", "qualify", "order", "vote", "claim"].includes(
      cmd,
    )
  )
    throw Error(
      "Use init, status, paper, qualify, order ID, vote ID REF or claim ID. Writes require --confirm.",
    );
  if (["qualify", "claim", "init", "vote"].includes(cmd) && !confirm)
    throw Error("Testnet writes require --confirm");
  if (cmd === "init") {
    if (process.env.IMMUNE_V11_KEY)
      throw Error("Unset IMMUNE_V11_KEY to create a separate Testnet identity");
    fs.mkdirSync(root, { recursive: true, mode: 0o700 });
    if (!fs.existsSync(key))
      fs.writeFileSync(key, Keypair.random().secret(), {
        mode: 0o600,
        flag: "wx",
      });
    if ((await server.getNetwork()).passphrase !== Networks.TESTNET)
      throw Error("Testnet only");
    const stat = fs.lstatSync(key);
    if (!stat.isFile() || stat.mode & 0o077)
      throw Error("Expected private key file with mode 600");
    const account = Keypair.fromSecret(
      fs.readFileSync(key, "utf8").trim(),
    ).publicKey();
    if (!(await server.getAccount(account).catch(() => null))) {
      const r = await fetch("https://friendbot.stellar.org/?addr=" + account, {
        signal: AbortSignal.timeout(45000),
      });
      if (!r.ok) throw Error("Retry init after Friendbot error " + r.status);
    }
    return { network: "Testnet", account };
  }
  const signed = !["status", "order"].includes(cmd);
  api = await client(signed ? key : null);
  const call = api.call;
  const state = await call("status");
  const account = state.signer;
  if (cmd === "status") return state;
  if (cmd === "order") return call("order", { id: id() });
  if (cmd === "claim") return call("claim", { id: id(), confirm });
  let p = await call("paper", { account });
  if (cmd === "paper") return p;
  if (!model) throw Error("Set IMMUNE_MODEL or IMMUNE_QWEN_GGUF");
  if (cmd === "vote") {
    const bill = await call("order", { id: id(), account });
    if (
      !p.valid ||
      p.model !== model ||
      BigInt(p.valid) <= BigInt(bill.end) ||
      bill.state !== 0 ||
      bill.ballot ||
      bill.reference !== args[1]
    )
      throw Error("Check model, eligibility, open order and exact reference");
    const stop = await decide(bill.text);
    print({ id: id(), reference: bill.reference, stop });
    return call("vote", {
      id: id(),
      reference: bill.reference,
      model,
      stop,
      confirm,
    });
  }
  const now = Number((await server.getLatestLedger()).closeTime);
  if (Number(p.valid) > now)
    return {
      account,
      active: true,
      model: p.model,
      valid: p.valid,
      scores: p.scores,
    };
  if (!p.attempt || Number(p.until) < now || p.scores.length) {
    print(await call("begin", { model, confirm }));
    p = await call("paper", { account });
  }
  if (p.model !== model) throw Error("Resume with the original model");
  const attempt = p.attempt;
  if (!p.sealed) {
    const stops = [];
    for (const item of p.cases) stops.push(await decide(item.note));
    print(await call("seal", { attempt, stops, confirm }));
  }
  const grade = await call("grade", { attempt, confirm });
  return { ...grade, passed: Number(grade.receipt.valid) > 0 };
}
try {
  print(await run());
} finally {
  await api?.close();
  await llm?.dispose();
}
