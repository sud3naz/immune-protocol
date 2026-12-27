// One operator-run pair for new applicants. Does not grant seats.
import { spawnSync } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { status, challenge } from "./dist/arena.js";
const mode = process.argv[4] ?? "private";
if (!["private", "demo"].includes(mode)) throw Error("Unknown mode");
const first = Number(process.argv[2]),
  duration = Number(process.argv[3] || 900);
if (
  !Number.isSafeInteger(first) ||
  first < 1 ||
  !Number.isInteger(duration) ||
  duration < 45 ||
  duration > 86400
)
  throw Error("Usage: node host-pair.mjs FIRST_ID SECONDS");
for (const id of [first, first + 1]) {
  const s = await status();
  if (!s.locked || s.id < id - 1 || s.id > first + 1)
    throw Error("Unexpected Arena round");
  if (
    s.id === id - 1 &&
    id === first &&
    s.id &&
    ["COMMIT", "REVEAL", "AWAIT_KEY"].includes((await challenge(s.id)).phase)
  )
    throw Error("Let the prior pair finish");
  console.log("Arena", id, "duration", duration);
  const child = spawnSync(
    process.execPath,
    [
      "examiner.mjs",
      String(id),
      String(duration),
      mode,
      id === first ? "20" : "10",
    ],
    { stdio: "inherit" },
  );
  if (child.status !== 0)
    throw Error("Resume with the same arguments and operator files");
  let r = await challenge(id);
  if (!r.verified) throw Error("Missing verified key. Do not admit.");
  console.log("Reveal until", new Date(r.deadline * 1000).toISOString());
  while (r.phase === "REVEAL") {
    await wait(8000);
    r = await challenge(id);
  }
  console.log("Graded", r.graded, "of", r.entered);
}
console.log("Verify candidates now, before opening another round.");
