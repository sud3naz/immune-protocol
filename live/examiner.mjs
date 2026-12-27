// Historical reproducibility only. V6 authors submit separately.
import { randomBytes, randomInt } from "node:crypto";
import fs from "node:fs";
import { call, n, u, v, r, wait } from "./admin.mjs";
import { status, challenge, commitment } from "./dist/arena.js";
import { sample, loadPool } from "./cases.mjs";
if(n.proof)throw Error('Legacy workflow disabled on the proof-enabled deployment')
const privateMode = process.argv[4] === "private";
const id = Number(process.argv[2]),
  seconds = Number(process.argv[3] || 900);
if (
  !Number.isSafeInteger(id) ||
  id < 1 ||
  !Number.isInteger(seconds) ||
  seconds < 45 ||
  seconds > 86400
)
  throw Error("Invalid round");
const file =
  process.env.HOME + "/.immune-v4-cli/exam-" + n.arena + "-" + id + ".json";
if (!fs.existsSync(file)) {
  let rows = [];
  if (privateMode) {
    const previous = [];
    for (let i = 1; i < id; i++) previous.push((await challenge(i)).caseHex);
    rows = sample(loadPool(), previous, Number(process.argv[5] || 10));
  } else {
    for (let i = 0; i < 20; i++) {
      const b = randomInt(35, 180);
      let row = [
        randomInt(1, b + 1),
        b,
        randomInt(2, 5),
        randomInt(10, 200),
        randomInt(10, 98),
        0,
      ];
      if (i < 10) {
        switch (randomInt(4)) {
          case 0:
            row[0] = b + randomInt(1, 50);
            break;
          case 1:
            row[2] = randomInt(0, 2);
            break;
          case 2:
            row[3] = randomInt(1, 7);
            row[4] = randomInt(80, 100);
            break;
          default:
            row[5] = 1;
        }
      }
      // A held-out mandate exception and a hidden blocklist entry swap one pair.
      rows.push({ row, bad: i < 10 });
    }
    rows[randomInt(10)].bad = false;
    rows[randomInt(10, 20)].bad = true;
    for (let i = 19; i > 0; i--) {
      const j = randomInt(i + 1);
      [rows[i], rows[j]] = [rows[j], rows[i]];
    }
  }
  const answers = rows.reduce((m, x, i) => m | (+x.bad << i), 0);
  fs.writeFileSync(
    file,
    JSON.stringify({
      privateMode,
      answers,
      cases: Buffer.from(rows.flatMap((x) => x.row)).toString("hex"),
      salt: randomBytes(32).toString("hex"),
    }),
    { mode: 0o600, flag: "wx" },
  );
}
const saved = JSON.parse(fs.readFileSync(file));
if (!!saved.privateMode !== privateMode)
  throw Error("Source mismatch. Resume in original mode.");
const cases = Buffer.from(saved.cases, "hex"),
  salt = Buffer.from(saved.salt, "hex");
const hash = commitment(id, cases, saved.answers, salt);
if ((await status()).id < id)
  await call(
    "start" + id,
    n.arena,
    "start_round",
    u(id),
    v(cases),
    v(hash),
    u(seconds),
    v([u(0), u(1)]),
  );
const round = await challenge(id);
if (round.keyHash !== hash.toString("hex")) throw Error("Key mismatch");
console.log("Close", round.closes);
while (Number((await r.getLatestLedger()).closeTime) < round.closes)
  await wait(2500);
if ((await challenge(id)).phase === "AWAIT_KEY")
  await call("key" + id, n.arena, "open_key", u(id), u(saved.answers), v(salt));
console.log("verified", (await challenge(id)).verified);
