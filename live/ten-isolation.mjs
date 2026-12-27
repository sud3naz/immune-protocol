// Local macOS demonstration only. The host administrator remains trusted.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
export const root = process.env.HOME + "/.immune-v10";
const labels = ["a", "b", "c", "erp", "treasury"];
export function home(i) {
  return root + "/" + labels[i];
}
export async function isolated(i, script, args, env = {}) {
  const dir = home(i);
  fs.mkdirSync(dir, { mode: 0o700, recursive: true });
  const blocked = labels
    .map((_, j) => home(j))
    .filter((x) => x !== dir)
    .concat(
      [
        ".immune-v4-cli",
        ".immune-v7",
        ".immune-v8",
        ".immune-v9",
        ".immune-guardian",
      ].map((x) => process.env.HOME + "/" + x),
    );
  const policy =
    "(version 1)(allow default)(deny file-read* file-write* " +
    blocked.map((x) => "(subpath " + JSON.stringify(x) + ")").join(" ") +
    ")(deny file-write* (subpath " +
    JSON.stringify(process.cwd()) +
    "))";
  const { stdout } = await promisify(execFile)(
    "/usr/bin/sandbox-exec",
    ["-p", policy, process.execPath, script, ...args],
    {
      timeout: 100000,
      env: {
        HOME: dir,
        PATH: process.env.PATH,
        IMMUNE_GGUF: process.env.HOME + "/.cache/immune7/qwen.gguf",
        ...env,
      },
    },
  );
  return stdout.trim();
}
export const engineLabel = "IMMUNE10:rolling+beancount+mad+linear-v1+";
