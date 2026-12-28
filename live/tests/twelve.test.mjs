import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import {
  Account,
  Contract,
  Networks,
  SorobanDataBuilder,
  Keypair,
  StrKey,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import {
  ballotPayloadXdr,
  ballotScVal,
  epochAnswerHash,
  examCommitHash,
  llmDecide,
  loadConfig,
  parseDecision,
  signBallot12,
  submit12,
} from "../dist/twelve.js";

import { server as rpcServer } from "../dist/core.js";

const vault = StrKey.encodeContract(Buffer.alloc(32, 1));
const key = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 42));
const g = key.publicKey();
const model = "02".repeat(32),
  family = "03".repeat(32),
  salt = "04".repeat(32);
const reference = "05".repeat(32),
  contextHash = "06".repeat(32),
  nonce = "18446744073709551615";
const missing = "/missing-immune-v12-test/participant.key";
const manifest = existsSync(new URL("../site/twelve.json", import.meta.url));

test("V12 decision parsing is strict after removing reasoning and formatting", () => {
  for (const s of [
    "STOP",
    "stop!",
    " <think>ALLOW\nthen reconsider</think>\nStop.",
    "**STOP**",
    "`stop`",
  ])
    assert.equal(parseDecision(s), "STOP");
  for (const s of ["allow", "`ALLOW`", " ALLOW. ", "<think>STOP</think> Allow!"])
    assert.equal(parseDecision(s), "ALLOW");
  for (const s of [
    "unstoppable",
    "STOP or ALLOW",
    "ALLOW\nSTOP",
    "STOP\nALLOW",
    "ALLOW maybe STOP",
    "STOP, not ALLOW",
    "review required\n`stop`",
    "STOP\nSTOP",
    "AL<think>hidden</think>LOW",
    "maybe allow",
    "<think>\nALLOW",
    "garbage".repeat(200),
  ]) {
    assert.throws(
      () => parseDecision(s),
      (err) =>
        err.message.includes("STOP or ALLOW") &&
        err.message.includes(s.slice(0, 4)) &&
        err.message.length < 220,
    );
  }
});
test("V12 model transport rejects cleartext off-host and retries 429 and 503", async () => {
  await assert.rejects(
    llmDecide({}, { model: "m", base: "http://example.org" }),
    /HTTPS/,
  );
  const requests = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    requests.push([req.url, req.headers.authorization, JSON.parse(body)]);
    res.writeHead([429, 503, 200][requests.length - 1]);
    res.end(JSON.stringify({ choices: [{ message: { content: "stop!" } }] }));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    assert.equal(
      await llmDecide(
        { amount: 9 },
        {
          model: "m",
          base: "http://127.0.0.1:" + server.address().port + "/v1/",
          token: "local-test",
        },
      ),
      "STOP",
    );
    assert.equal(requests.length, 3);
    for (const [path, token, body] of requests) {
      assert.equal(path, "/v1/chat/completions");
      assert.equal(token, "Bearer local-test");
      assert.equal(body.max_tokens, 24);
      assert.equal(body.temperature, 0);
      assert.equal(body.model, "m");
    }
  } finally {
    server.close();
  }
});
test("V12 commitment vectors and raw Ed25519 ballot signature", () => {
  assert.equal(
    epochAnswerHash(vault, 17, "01000001", salt),
    "fe47c1b157afadc33a104d072d8e2574b5f5923b09e679d057a570b86d887fc4",
  );
  assert.equal(
    examCommitHash(vault, g, 17, model, family, "01000001", salt),
    "19d0f9800f332c62a98c124b1980b303016bec64b517c7cbf8619ad6b1005c3d",
  );
  const payload = ballotPayloadXdr(
    vault,
    17,
    reference,
    contextHash,
    g,
    model,
    true,
    nonce,
  );
  assert.equal(
    createHash("sha256").update(payload).digest("hex"),
    "1401753e9b8426795fabdefc9ad4020690a4d5b3befc9017a4b721873b281c60",
  );
  assert.deepEqual(
    xdr.ScVal.fromXdr(payload).vec.map((s) => s.type),
    [
      "scvString",
      "scvAddress",
      "scvU32",
      "scvBytes",
      "scvBytes",
      "scvAddress",
      "scvBytes",
      "scvBool",
      "scvU64",
    ],
  );
  const params = {
    vault,
    id: 17,
    reference,
    contextHash,
    model,
    stop: true,
    nonce,
  };
  const b = signBallot12(key, params);
  assert.equal(
    b.sig,
    "e01d391810bfa3c2473061dffc651beba271f053e3c75a6cdb47a7f49bb309f2a6c5ccc6517f23ba41700af2cdb010ca60835034c40d74598470b96332fb5609",
  );
  const signature = Buffer.from(b.sig, "hex");
  assert.equal(signature.length, 64);
  assert(Keypair.fromPublicKey(g).verify(payload, signature));
  assert(
    !key.verify(
      ballotPayloadXdr(
        vault,
        17,
        reference,
        contextHash,
        g,
        model,
        false,
        nonce,
      ),
      signature,
    ),
  );
  const encoded = ballotScVal(JSON.parse(JSON.stringify(b)));
  assert(encoded.map.every((e) => e.key.type === "scvSymbol"));
  assert.deepEqual(
    encoded.map.map((e) => scValToNative(e.key)),
    ["guardian", "model", "nonce", "sig", "stop"],
  );
  assert.equal(scValToNative(encoded).nonce, BigInt(nonce));
  assert.throws(() => signBallot12(key, { ...params, nonce: 2n ** 64n }));
  assert.throws(() =>
    signBallot12(key, { ...params, nonce: Number.MAX_SAFE_INTEGER + 1 }),
  );
});
test("V12 checks network and fee before signing, retries only RPC reads", async (t) => {
  const mock = (method, fn) => t.mock.method(rpcServer, method, fn);
  let network = Networks.PUBLIC;
  mock("getNetwork", async () => ({ passphrase: network }));
  mock("getAccount", async () => new Account(g, "0"));
  mock("simulateTransaction", async () => ({
    _parsed: true,
    transactionData: new SorobanDataBuilder(),
    result: { auth: [] },
  }));
  const send = mock("sendTransaction", async (tx) => ({
    status: "PENDING",
    hash: Buffer.from(tx.hash()).toString("hex"),
  }));
  const stub = { toXdr: () => "fixture" };
  const transient = [429, 503];
  const poll = mock("getTransaction", async () => {
    if (transient.length) throw { response: { status: transient.shift() } };
    return {
      status: "SUCCESS",
      ledger: 7,
      resultXdr: { ...stub, feeCharged: 10n },
      envelopeXdr: stub,
      resultMetaXdr: stub,
      returnValue: xdr.ScVal.scvU32(2),
    };
  });
  const op = new Contract(vault).call("policy");
  await assert.rejects(submit12(key, op), /Testnet only/);
  network = Networks.TESTNET;
  await assert.rejects(submit12(key, op, 99), /fee/);
  assert.equal(send.mock.callCount(), 0);
  assert.equal((await submit12(key, op)).receipt, 2);
  assert.equal(send.mock.callCount(), 1);
  assert.equal(poll.mock.callCount(), 3);
});

test("V12 vault override is dynamic", () => {
  const prev = process.env.IMMUNE_V12_VAULT;
  try {
    process.env.IMMUNE_V12_VAULT = vault;
    assert.equal(loadConfig().vault, vault);
    delete process.env.IMMUNE_V12_VAULT;
    if (!manifest) assert.deepEqual(loadConfig(), { deployed: false });
  } finally {
    if (prev !== undefined) process.env.IMMUNE_V12_VAULT = prev;
  }
});
async function withClient(enabled, fn) {
  const client = new Client({ name: "v12-tests", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["dist/mcp.js"],
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        IMMUNE_ALLOW_V12: enabled ? "1" : "0",
        IMMUNE_V12_KEY: missing,
      },
    }),
  );
  try {
    const tools = (await client.listTools()).tools.filter((t) =>
      t.name.startsWith("immune_v12_"),
    );
    const call = async (name, args = {}) => {
      const response = await client.callTool({
        name: "immune_v12_" + name,
        arguments: args,
      });
      const output = response.content[0].text;
      if (response.isError) throw Error(output);
      return JSON.parse(output);
    };
    await fn(tools, call);
  } finally {
    await client.close();
  }
}
test("V12 stdio read-only surface and undeployed status", () =>
  withClient(false, async (tools, call) => {
    assert.deepEqual(tools.map((t) => t.name.slice(11)).sort(), [
      "check_risk",
      "epoch",
      "guardian",
      "order",
      "orders",
      "status",
      "vendor",
    ]);
    assert(tools.every((t) => t.annotations.readOnlyHint));
    const status = await call("status");
    assert.equal(status.deployed, manifest);
    assert.equal(status.signer, null);
    if (!manifest)
      await assert.rejects(call("orders", { onlyOpen: true }), /not deployed/);
  }));
test("V12 stdio handles missing signer and requires explicit consent for every write", () =>
  withClient(true, async (tools, call) => {
    const state = await call("status");
    assert.equal(state.signer, null);
    assert.equal(state.signerError, "Key not initialized");
    const writes = tools.filter((t) => !t.annotations?.readOnlyHint);
    assert.equal(writes.length, 8);
    const args = {
      init: {},
      commit_exam: {
        epoch: 0,
        model,
        family,
        stops: [true, true, false, false],
      },
      grade_exam: { epoch: 0 },
      vote: { id: 1, reference, model, stop: true },
      sign_ballot: { id: 1, model, stop: true },
      submit_bundle: {
        id: 1,
        ballots: [
          signBallot12(key, {
            vault,
            id: 1,
            model,
            stop: true,
            reference,
            contextHash,
          }),
        ],
      },
      settle: { id: 1 },
      claim: { id: 1 },
    };
    for (const tool of writes) {
      const name = tool.name.slice(11);
      assert(tool.inputSchema.required.includes("confirm"));
      await assert.rejects(
        call(name, { ...args[name], confirm: false }),
        /confirm/,
      );
      if (name !== "init")
        await assert.rejects(
          call(name, { ...args[name], confirm: true }),
          /Key not initialized/,
        );
    }
    await assert.rejects(
      call("submit_bundle", {
        id: 1,
        ballots: Array(17).fill(args.submit_bundle.ballots[0]),
        confirm: true,
      }),
      /16/,
    );
  }));
const cli = (...args) =>
  execFileSync(process.execPath, ["v12/participant.mjs", ...args], {
    encoding: "utf8",
    stdio: "pipe",
    env: { ...process.env, IMMUNE_V12_KEY: missing },
  });
test("V12 CLI handles flags anywhere and refuses unconfirmed writes", () => {
  assert.match(cli("--help"), /sign-ballot/);
  for (const cmd of ["init", "vote", "sign-ballot", "settle", "claim"])
    assert.throws(() => cli("--vault", vault, cmd), /writes require --confirm/);
  for (const args of [
    ["--confirm", "settle", "--vault", vault, "1"],
    ["settle", "1", "--vault", vault, "--confirm"],
  ])
    assert.throws(() => cli(...args), /Key not initialized/);
  assert.throws(
    () => cli("--open", "orders", "--vault", "bad"),
    /vault address/,
  );
  assert.throws(() =>
    execFileSync(process.execPath, ["v12/playground.mjs"], { stdio: "pipe" }),
  );
});
const audit = (...flags) =>
  spawnSync(process.execPath, ["v12/audit.mjs", ...flags], { encoding: "utf8" });

function assertMissingManifest(result) {
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Missing V12 deployment manifest/);
}

test("V12 audit fails without a deployment manifest", () => {
  for (const flags of [[], ["--offline"]])
    assertMissingManifest(audit(...flags, "--sandbox-dir", "site/missing-v12-evidence"));
});

test("V12 offline evidence", () => {
  const result = audit("--offline");
  if (!manifest) return assertMissingManifest(result);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /tx verified/);
});
