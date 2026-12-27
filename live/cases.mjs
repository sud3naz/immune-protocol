// Operator only. Input rows are [amount, remaining, approvals, ageDays, outflowPercent, repeat, stop].
import { randomInt } from "node:crypto";
import { readFileSync, statSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { resolve, sep } from "node:path";
export function loadPool() {
  const folder = realpathSync(resolve(homedir(), ".immune-v4-cli"));
  const path = realpathSync(resolve(folder, "private-cases.json"));
  const st = statSync(path);
  if (
    !path.startsWith(folder + sep) ||
    !st.isFile() ||
    st.mode & 0o077 ||
    st.size > 8000000
  )
    throw Error("Expected a restricted private case file outside the site");
  return JSON.parse(readFileSync(path, "utf8"));
}
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function sample(pool, previous, min = 10) {
  const seen = new Set(),
    used = new Set();
  for (const batch of previous) {
    if (!/^[0-9a-f]{240}$/.test(batch)) throw Error("Missing historical batch");
    for (const row of batch.match(/.{12}/g)) used.add(row);
  }
  const groups = [[], []];
  if (!Array.isArray(pool)) throw Error("Expected array of rows");
  for (const entry of pool) {
    if (
      !Array.isArray(entry) ||
      entry.length !== 7 ||
      typeof entry[6] !== "boolean"
    )
      throw Error("Bad pool schema");
    const row = entry.slice(0, 6);
    if (
      row.some((x) => !Number.isInteger(x) || x < 0 || x > 255) ||
      !row[0] ||
      row[4] > 100 ||
      row[5] > 1
    )
      throw Error("Invalid features");
    const hex = Buffer.from(row).toString("hex");
    if (seen.has(hex)) throw Error("Duplicate features");
    seen.add(hex);
    if (!used.has(hex)) groups[+entry[6]].push({ row, bad: entry[6] });
  }
  if (groups.some((g) => g.length < min))
    throw Error("Insufficient unseen cases per class");
  return shuffle(groups.flatMap((g) => shuffle(g).slice(0, 10)));
}
