// Read a single posted, fully outstanding vendor bill. No writes or redirects.
// Run from a trusted operator shell. Use a dedicated read-only Odoo user.
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { journal } from "../dist/books.js";
import n from "../site/net.json" with { type: "json" };
import c from "../site/ten.json" with { type: "json" };
export async function validateOdoo(
  mapping,
  env = process.env,
  request = fetch,
) {
  const { origin, database, company, partner, move, bill } = mapping;
  const url = new URL(origin);
  if (
    url.origin !== origin ||
    url.protocol !== "https:" ||
    origin !== env.ODOO_APPROVED_ORIGIN ||
    !env.ODOO_API_KEY ||
    !/^[-A-Za-z0-9_.]{1,120}$/.test(database) ||
    ![company, partner, move].every((v) => Number.isSafeInteger(v) && v > 0) ||
    bill.asset !== n.asset ||
    bill.until <= Date.now() / 1000
  )
    throw Error("Unapproved Odoo configuration or bill");
  await journal(c.vault, bill);
  const response = await request(origin + "/json/2/account.move/search_read", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(10000),
    headers: {
      Authorization: "bearer " + env.ODOO_API_KEY,
      "X-Odoo-Database": database,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      domain: [
        ["id", "=", move],
        ["company_id", "=", company],
        ["partner_id", "=", partner],
        ["move_type", "=", "in_invoice"],
        ["state", "=", "posted"],
        ["payment_state", "=", "not_paid"],
      ],
      fields: [
        "id",
        "company_id",
        "partner_id",
        "ref",
        "currency_id",
        "amount_total",
        "amount_residual",
        "state",
        "payment_state",
        "move_type",
        "write_date",
      ],
      limit: 2,
      context: { allowed_company_ids: [company] },
    }),
  });
  if (!response.ok) throw Error("Odoo HTTP " + response.status);
  const results = await response.json();
  if (!Array.isArray(results) || results.length !== 1)
    throw Error("Expected one open payable");
  const r = results[0];
  // Decimal conversion is deliberately limited to the small XLM pilot.
  const sameMoney = (value) =>
    typeof value === "number" &&
    value > 0 &&
    value <= 100 &&
    Number(value.toFixed(7)) === value &&
    BigInt(value.toFixed(7).replace(".", "")) === BigInt(bill.amount);
  if (
    r.id !== move ||
    r.company_id?.[0] !== company ||
    r.partner_id?.[0] !== partner ||
    r.ref !== bill.invoice ||
    r.state !== "posted" ||
    r.move_type !== "in_invoice" ||
    r.payment_state !== "not_paid" ||
    r.currency_id?.[1] !== "XLM" ||
    !sameMoney(r.amount_total) ||
    !sameMoney(r.amount_residual) ||
    !r.write_date
  )
    throw Error("Book and ERP disagree");
  return bill;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const mapping = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  console.log(JSON.stringify(await validateOdoo(mapping)));
}
