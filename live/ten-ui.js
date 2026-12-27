import { audit9 } from "./src/nine.ts";
import { behavior, rolling } from "./src/mandate.ts";
import { verifyHistory, joinHash } from "./src/mandate.ts";
import { bytes, verifyStatements } from "./src/seven.ts";
import { Keypair } from "@stellar/stellar-sdk";
import { journal, reconcile, checkEnvelope } from "./src/books.ts";
import { xdr } from "@stellar/stellar-sdk";
function legacy() {
  if (
    location.hash &&
    !["#ten", "#payments", "#receipt", "#policy"].includes(location.hash)
  )
    location.replace("lab.html" + location.hash);
}
legacy();
window.addEventListener("hashchange", legacy);
const $ = (id) => document.getElementById(id);
const put = (id, value) => ($(id).textContent = value);
const xlm = (n) => (Number(n) / 10000000).toFixed(5) + " XLM";
const fmt = (n) => Number(n).toLocaleString("en-US");
const read = async (file) => {
  const r = await fetch(file + ".json");
  if (!r.ok) throw Error(file);
  return r.json();
};
const [n, c, bills, h, records, tx, a] = await Promise.all(
  [
    "net",
    "ten",
    "bills10",
    "history10",
    "ten-records",
    "receipts",
    "archive10",
  ].map(read),
);
const labels = ["Routine payment", "Price increase", "New recipient"];
let current = 0,
  epoch = 0;
const p = await read("plan10");
const anchor = {
  ...p,
  until: BigInt(p.until),
  transaction: bytes(p.transaction),
  samples: p.samples.map(BigInt),
  orgs: p.orgs.map(bytes),
  hosts: p.hosts.map(bytes),
  controls: p.controls.map(bytes),
};
verifyHistory(n, anchor, h);
const fingerprint = await joinHash(n, c, anchor);
if (
  a.consents.length !== 3 ||
  a.consents.some(
    (s, i) =>
      !Keypair.fromPublicKey(c.witnesses[i]).verify(
        bytes(fingerprint),
        bytes(s),
      ),
  )
)
  throw Error("Enrollment mismatch");
const snapshots = [];
const windowAt = (id) => snapshots[id];
let recent = anchor.samples.slice(),
  total = 0n;
function replay(id) {
  const b = bills[id],
    row = a.rows[id],
    amount = BigInt(b.amount),
    spent = BigInt(row.spent);
  const risk = rolling(anchor, windowAt(id), b.to, amount, spent);
  const paid = !(risk.high || risk.changed || risk.budget);
  if (row.hash !== tx["v10-" + id + "-settle"]) throw Error("Hash mismatch");
  checkEnvelope(
    row.hash,
    { order: BigInt(id), ledger: row.ledger },
    c.vault,
    b,
    paid,
    row.envelope,
    xdr.TransactionMeta.fromXdr(row.meta, "base64"),
  );
  return { risk, paid, row, b, old: behavior(anchor, b.to, amount, spent) };
}
const cases = [];
for (const [id, b] of bills.entries()) {
  snapshots.push(recent.slice());
  const info = replay(id);
  const { ref } = await journal(c.vault, b);
  await reconcile(
    c,
    b,
    {
      to: b.to,
      amount: BigInt(b.amount),
      until: BigInt(b.until),
      signatures: info.row.signatures.map(bytes),
    },
    n.asset,
    ref,
  );
  if (total !== BigInt(info.row.spent)) throw Error("Spend mismatch");
  for (const seat of [0, 1, 3]) {
    const pair = records[id][seat];
    for (const report of pair) {
      const checks = report.record.checks;
      if (
        report.seat !== seat ||
        checks.mandate !== fingerprint ||
        checks.ref !== ref ||
        JSON.stringify(checks.samples) !== JSON.stringify(recent.map(String))
      )
        throw Error("Archive mismatch");
    }
    await verifyStatements(
      c,
      pair[0].record.subject,
      !info.paid,
      BigInt(b.amount),
      pair,
      undefined,
      !info.paid,
    );
  }
  if (info.paid) {
    total += BigInt(b.amount);
    recent.shift();
    recent.push(BigInt(b.amount));
  }
  cases.push(info);
  const button = document.createElement("button");
  button.dataset.result = info.paid ? "paid" : "held";
  button.setAttribute("aria-controls", "receipt");
  button.innerHTML =
    '<span class="row"><span class="invoice-id"><svg><use href="#file"/></svg></span><span class="state"><svg><use/></svg></span></span><span class="amount"></span><span class="caption"><span></span><svg><use href="#arrow"/></svg></span>';
  button.querySelector(".invoice-id").append(b.invoice);
  button
    .querySelector(".state use")
    .setAttribute("href", info.paid ? "#ok" : "#hold");
  button.querySelector(".state").append(info.paid ? "Paid" : "Held");
  const unit = document.createElement("small");
  unit.textContent = "XLM";
  button.querySelector(".amount").append(xlm(b.amount).split(" ")[0], unit);
  button.querySelector(".caption span").textContent = labels[id];
  button.onclick = () => choose(id);
  $("invoices").append(button);
}
const list = [...$("invoices").children];
const filters = [...document.querySelectorAll("[data-filter]")];
for (const filter of filters) {
  const matches = (el) =>
    filter.dataset.filter === "all" ||
    el.dataset.result === filter.dataset.filter;
  filter.querySelector("span").textContent = list.filter(matches).length;
  filter.onclick = () => {
    filters.forEach((el) =>
      el.setAttribute("aria-pressed", String(el === filter)),
    );
    list.forEach((el) => (el.hidden = !matches(el)));
    if (list[current].hidden) choose(list.findIndex(matches));
  };
}
function choose(id) {
  current = id;
  epoch++;
  $("report").dataset.check = "archive";
  const { risk, paid, row, b, old } = cases[id];
  [...$("invoices").children].forEach((el, i) =>
    el.setAttribute("aria-pressed", String(id === i)),
  );
  put("ticket", b.invoice + "  /  " + b.supplier);
  put("stamp", paid ? "TRANSFER CONFIRMED" : "NO TRANSFER");
  $("stamp").classList.toggle("held", !paid);
  put(
    "headline",
    ["Payment released", "Amount above limit", "Recipient mismatch"][id],
  );
  const pct = (m) =>
    ((Number(b.amount) / Number(m) - 1) * 100).toFixed(1) + "%";
  put(
    "why",
    [
      "The recipient matches the approved wallet. This payment replaces the oldest entry and shifts the median from 100,000 to 99,000 stroops.",
      "Up " +
        pct(old.median) +
        " against the starting median, but " +
        pct(risk.median) +
        " against the updated one. The new amount crosses both risk thresholds.",
      "The amount fits the usual range. The approved address ends in " +
        h.to.slice(-7) +
        ". This bill points to " +
        b.to.slice(-7) +
        ". The vault keeps the funds.",
    ][id],
  );
  $("bars").replaceChildren();
  [...windowAt(id), BigInt(b.amount)].forEach((v, i) => {
    const el = document.createElement("div");
    el.className = "bar" + (i === 9 && !paid ? " held" : "");
    const value = document.createElement("i");
    value.textContent = Number(v) / 1000 + "k";
    el.append(value);
    el.style.height = Number(v) / 1600 + "%";
    el.title = fmt(v) + " stroops";
    $("bars").append(el);
  });
  put("median", fmt(risk.median));
  const reports = Object.values(records[id]).flat();
  put("llm", [...new Set(reports.map((t) => t.record.run.output))].join(" / "));
  put("transfer", paid ? xlm(b.amount) : "0 XLM");
  $("tx").href = "https://stellar.expert/explorer/testnet/tx/" + row.hash;
  $("machines").replaceChildren();
  c.witnesses.forEach((_, i) => {
    const machine = document.createElement("div");
    machine.className = "machine";
    const rows = reports.filter((t) => t.index === i);
    machine.textContent =
      "VM 0" +
      (i + 1) +
      " · " +
      rows[0].record.machine.split("/")[1].slice(0, 8) +
      " · " +
      rows.length +
      " signed reports";
    $("machines").append(machine);
  });
  put(
    "post",
    paid
      ? "Debit payable · Credit Stellar · " + xlm(b.amount)
      : b.invoice + " remains open · 0 XLM posted",
  );
  put(
    "report",
    "Archive checked locally · Ledger " +
      row.ledger +
      ". Run a live check to confirm inclusion.",
  );
  $("verify").disabled = false;
  put("verify", "Verify on Stellar");
}
$("verify").onclick = async () => {
  const id = current,
    version = ++epoch;
  $("verify").disabled = true;
  put("verify", "Checking Stellar…");
  $("report").dataset.check = "checking";
  put(
    "report",
    "Reading the vault, checking invoice signatures, guardian evidence and the settlement event…",
  );
  try {
    const result = await audit9(n, c, bills[id], h, id, tx, records[id]);
    if (
      result.paid !== cases[id].paid ||
      JSON.stringify(result.samples) !==
        JSON.stringify(windowAt(id).map(String))
    )
      throw Error("Mismatch");
    if (version === epoch) {
      put(
        "report",
        "Live Testnet match · Ledger " +
          result.ledger +
          " · " +
          result.votes.length +
          " votes · 6 witness signatures · " +
          (result.paid ? "1 XLM transfer event" : "0 XLM transfer events"),
      );
      $("report").dataset.check = "pass";
      put("verify", "Verified ✓");
    }
  } catch (err) {
    if (version === epoch) {
      put(
        "report",
        "Live check incomplete. RPC data may have expired or evidence may differ. Showing archived results only.",
      );
      $("report").dataset.check = "error";
      put("verify", "Retry live check");
      console.error(err);
    }
  } finally {
    if (version === epoch) $("verify").disabled = false;
  }
};
choose(0);
$("desk").hidden = false;
$("init").hidden = true;
document.querySelector(".filters").hidden = false;
