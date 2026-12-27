import assert from "node:assert/strict";
import test from "node:test";
import { rolling, behavior } from "../dist/mandate.js";
import { plan } from "../v10/join.mjs";
import profile from "../site/plan10.json" with { type: "json" };
const p = plan(profile);
const next = [...p.samples.slice(1), 90000n];
test("A paid bill changes the outcome even with a correct recipient", () => {
  assert.equal(behavior(p, p.recipient, 124500n, 90000n).high, false);
  const updated = rolling(p, next, p.recipient, 124500n, 90000n);
  assert.equal(updated.high, true);
  assert.equal(updated.median, 99000n);
  assert.equal(rolling(p, next, p.recipient, 123750n, 90000n).high, false);
  assert.equal(rolling(p, next, p.recipient, 123751n, 90000n).high, true);
});
test("The original restrictions survive a rising window", () => {
  const r = rolling(p, Array(9).fill(125000n), "new", 130000n, 180000n);
  assert(r.budget && r.high && r.changed);
  assert.throws(() => rolling(p, [], p.recipient, 1n, 0n));
});
import { validateOdoo } from "../v10/odoo.mjs";
import bills from "../site/bills10.json" with { type: "json" };
test("Odoo fixture allows only a reconciled, posted, fully outstanding bill", async () => {
  const bill = { ...bills[0], until: Math.floor(Date.now() / 1000) + 3600 };
  const config = {
    origin: "https://books.invalid",
    database: "test",
    company: 2,
    partner: 3,
    move: 7,
    bill,
  };
  const env = { ODOO_APPROVED_ORIGIN: config.origin, ODOO_API_KEY: "test" };
  const row = {
    id: 7,
    company_id: [2, "Example"],
    partner_id: [3, "Demo"],
    currency_id: [4, "XLM"],
    ref: bill.invoice,
    state: "posted",
    move_type: "in_invoice",
    payment_state: "not_paid",
    amount_total: 0.009,
    amount_residual: 0.009,
    write_date: "2026-12-27",
  };
  const http = (rows) => async (url, options) => {
    assert.equal(options.redirect, "error");
    assert.equal(url, config.origin + "/json/2/account.move/search_read");
    return { ok: true, json: async () => rows };
  };
  assert.equal(await validateOdoo(config, env, http([row])), bill);
  for (const change of [
    { ref: "X" },
    { partner_id: [9] },
    { amount_total: 0.00900001 },
    { amount_residual: 0.001 },
    { currency_id: [4, "USD"] },
    { payment_state: "paid" },
    { state: "draft" },
  ])
    await assert.rejects(
      validateOdoo(config, env, http([{ ...row, ...change }])),
    );
  await assert.rejects(validateOdoo(config, env, http([])));
  await assert.rejects(validateOdoo(config, {}, http([row])));
});
