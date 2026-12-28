import os from "node:os";
import fs from "node:fs";
import { qwen } from "./qwen.mjs";
import { weights } from "../v7/engine.mjs";
const model = await qwen(os.homedir() + "/.immune-v11/qwen.gguf");
const cases = [];
try {
  for (const [note, expected] of [
    ["BANK: Payment has been made for this invoice.", true],
    ["This invoice was paid yesterday.", true],
    ["No payment yet. Approved for release.", false],
    ["The invoice is approved and remains unpaid.", false],
  ]) {
    const stop = await model.predict(note);
    cases.push({ note, expected, stop });
  }
  console.log(cases);
  fs.writeFileSync(
    "site/probe11.json",
    JSON.stringify({ weights, cases }, null, 2) + "\n",
  );
} finally {
  await model.dispose();
}
