// Explicit, operator-triggered MCP write test against a new controlled Testnet order.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { predict } from "./dist/observer.js";
import assert from "node:assert/strict";
import fs from "node:fs";
const c = new Client({ name: "testnet-shadow-demo", version: "1.0" });
await c.connect(
  new StdioClientTransport({
    command: process.execPath,
    args: ["dist/mcp.js"],
    env: { IMMUNE_ALLOW_SUBMIT: "1" },
  }),
);
try {
  const invoke = async (name, args = {}) => {
    const r = await c.callTool({ name, arguments: args });
    if (r.isError) throw Error(r.content[0].text);
    return JSON.parse(r.content[0].text);
  };
  const before = await invoke("immune_vault");
  const id = before.id;
  assert.ok(
    id >= 2 &&
      !before.done &&
      !before.heldAt &&
      before.ready * 1000 > Date.now(),
  );
  const receipt = await invoke("immune_watch", { id, stop: predict(before) });
  const saved = await invoke("immune_opinion", {
    id,
    account: receipt.account,
  });
  const after = await invoke("immune_vault", { id });
  assert.equal(saved.data[0], true);
  assert.equal(saved.data[1], receipt.ledger);
  for (const field of [
    "done",
    "clearMask",
    "stopMask",
    "heldAt",
    "amountStroops",
  ])
    assert.equal(after[field], before[field]);
  console.log(receipt);
  fs.writeFileSync(
    "mcp-observation-" + id + ".json",
    JSON.stringify({ before, receipt, saved, after }, null, 2),
  );
} finally {
  await c.close();
}
