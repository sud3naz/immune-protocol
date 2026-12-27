// Empirical checks on synthetic amounts only, not a measure of fraud detection.
import assert from "node:assert/strict";
import { behavior } from "./dist/mandate.js";
import { plan } from "./v9/join.mjs";
import profile from "./site/plan9.json" with { type: "json" };
const p = plan(profile);
const test = (amount, spent = 0, to = p.recipient, data = p) => {
  const r = behavior(data, to, BigInt(amount), BigInt(spent));
  return (
    [r.high && "amount", r.changed && "recipient", r.budget && "budget"]
      .filter(Boolean)
      .join("+") || "clear"
  );
};
const cases = [
  ["median", test(100000), "clear"],
  ["exact +25%", test(125000), "clear"],
  ["one stroop above", test(125001), "amount"],
  ["new payee", test(100000, 0, "other"), "recipient"],
  ["two signals", test(185000, 0, "other"), "amount+recipient"],
  ["exact spend", test(100000, 200000), "clear"],
  ["spend plus one", test(100000, 200001), "budget"],
  [
    "one extreme historical payment",
    test(185000, 0, p.recipient, {
      ...p,
      samples: [500000n, ...p.samples.slice(1)],
    }),
    "amount",
  ],
  ["legitimate 30 percent increase also flagged", test(130000), "amount"],
  [
    "synthetic new invoice at familiar amount slips through this rule",
    test(100000, 100000),
    "clear",
  ],
  [
    "biased baseline changes verdict",
    test(185000, 0, p.recipient, { ...p, samples: Array(9).fill(185000n) }),
    "clear",
  ],
];
for (const [name, actual, expected] of cases) {
  assert.equal(actual, expected, name);
  console.log(name, actual);
}
