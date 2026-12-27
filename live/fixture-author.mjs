import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { randomInt } from "node:crypto";
import { Keypair } from "@stellar/stellar-sdk";
import { contribute } from "./author-engine.mjs";
const [task, id, s, pool] = process.argv.slice(2);
const index = Number(s);
if (
  process.env.IMMUNE_DEMO_AUTHOR !== "1" ||
  pool !== "--fixture" ||
  ![0, 1].includes(index)
)
  throw Error("Test fixture only");
const who = Keypair.fromSecret(
  JSON.parse(readFileSync(homedir() + "/.immune-v4-cli/lab6.json"))[index],
);
function fixture() {
  const all = [];
  for (let k = 0; k < 10; k++) {
    const limit = randomInt(45, 120),
      bad = k < 5;
    const row = [
      randomInt(1, limit),
      limit,
      randomInt(2, 5),
      randomInt(8, 200),
      randomInt(5, 90),
      0,
    ];
    if (bad) {
      if (index === 0) {
        if (k % 2) row[0] = limit + randomInt(1, 28);
        else row[2] = randomInt(2);
      } else if (k % 2) {
        row[3] = randomInt(1, 7);
        row[4] = randomInt(80, 98);
      } else row[5] = 1;
    }
    all.push([...row, bad]);
  }
  return all;
}
await contribute(who, task, id, s, pool, fixture);
