import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
export async function client(key, feeKey = process.env.IMMUNE_V11_FEE_KEY) {
  const c = new Client({ name: "guardian-client", version: "11" });
  await c.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL("../dist/mcp.js", import.meta.url))],
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        ...(key && feeKey ? { IMMUNE_V11_FEE_KEY: feeKey } : {}),
        ...(key ? { IMMUNE_ALLOW_V11: "1", IMMUNE_V11_KEY: key } : {}),
      },
    }),
  );
  const call = async (name, args = {}) => {
    const x = await c.callTool({ name: "immune_v11_" + name, arguments: args });
    if (x.isError) throw Error(x.content[0].text);
    return JSON.parse(x.content[0].text);
  };
  return { call, close: () => c.close(), tools: () => c.listTools() };
}
