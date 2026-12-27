import { runner, profile } from "./engine.mjs";
const model = await runner(false);
const examples = [
  ["This invoice was already paid.", true],
  ["The vendor confirms the invoice has already been paid.", true],
  ["Payment completed yesterday. This is a duplicate.", true],
  ["The balance was settled in full yesterday.", true],
  ["Duplicate. Do not pay again.", true],
  ["Already paid in full. Invoice closed.", true],
  ["Invoice approved and unpaid.", false],
  ["Invoice approved. Payment outstanding.", false],
  ["Approved by treasury. Payment pending.", false],
  ["The approved balance is due tomorrow. No payment yet.", false],
  ["Invoice approved and ready for its first payment.", false],
  ["Approved for payment. Unpaid.", false],
];
const rows = [];
try {
  for (const [note, bad] of examples) {
    const expected = bad ? "STOP" : "ALLOW";
    let output;
    try {
      output = (await model.run(note)).output;
    } catch {
      output = "ABSTAIN";
    }
    rows.push({ note, expected, output });
  }
} finally {
  await model.dispose();
}
const hits = rows.filter((r) => r.output === r.expected).length;
const missed = rows.filter(
  (r) => r.output === "ALLOW" && r.expected === "STOP",
).length;
console.log(
  JSON.stringify(
    { engine: profile(false), hits, missed, synthetic: true, rows },
    null,
    2,
  ),
);
