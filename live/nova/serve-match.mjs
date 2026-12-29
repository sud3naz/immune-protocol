// Run with node nova/serve-match.mjs. Intentionally loopback-only.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { checkText } from "./match-run.mjs";
const origin = "http://127.0.0.1:7497";
let busy = false;
const types = {
  html: "text/html",
  css: "text/css",
  js: "text/javascript",
  json: "application/json",
  woff2: "font/woff2",
  webp: "image/webp",
  svg: "image/svg+xml",
  mp4: "video/mp4",
  zip: "application/zip",
};
createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; frame-ancestors 'none'; connect-src 'self' https://soroban-testnet.stellar.org https://horizon-testnet.stellar.org; object-src 'none'",
  );
  const fail = (code) => res.writeHead(code).end();
  if (req.headers.host !== "127.0.0.1:7497") return fail(403);
  if (req.method === "POST" && req.url === "/match") {
    if (
      req.headers.origin !== origin ||
      req.headers["content-type"] !== "application/json"
    )
      return fail(403);
    if (busy) return fail(429);
    busy = true;
    try {
      let data = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        data += chunk;
        if (data.length > 4096) return fail(413);
      }
      const { text, amount } = JSON.parse(data);
      const result = await checkText(text, amount);
      res
        .writeHead(200, { "Content-Type": "application/json" })
        .end(JSON.stringify(result));
    } catch {
      fail(422);
    } finally {
      busy = false;
    }
    return;
  }
  if (req.method !== "GET") return fail(405);
  const path = req.url.split("?")[0];
  const name = path === "/" ? "index.html" : path.slice(1);
  const type = types[name.split(".").pop()];
  if (!/^[a-z0-9_-]+\.[a-z0-9]+$/i.test(name) || !type) return fail(404);
  try {
    const data = await readFile(new URL("../site/" + name, import.meta.url));
    res.writeHead(200, { "Content-Type": type }).end(data);
  } catch {
    fail(404);
  }
}).listen(7497, "127.0.0.1", () => console.log(origin + "/#nova"));
