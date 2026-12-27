import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
const c = new Client({ name: "IMMUNE-check", version: "10" });
await c.connect(
  new StdioClientTransport({
    command: process.execPath,
    args: ["dist/mcp.js"],
  }),
);
try {
  for (const id of [0, 1, 2]) {
    const r = await c.callTool({
      name: "immune_memory_v10",
      arguments: { id },
    });
    assert(!r.isError, r.content[0].text);
    const result = JSON.parse(r.content[0].text);
    assert.equal(result.paid, id === 0);
    console.log(id, result.hash, result.paid, result.risk.median);
  }
} finally {
  await c.close();
}
