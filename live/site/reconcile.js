import { compare } from "./match-compare.js";
import { match, route } from "./match-policy.js";
const local = location.origin === "http://127.0.0.1:7497";
const fmt = (n) => BigInt(n).toLocaleString("en-US");
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const txLink = (tx, title) =>
  '<a href="https://stellar.expert/explorer/testnet/tx/' +
  tx +
  '" target="_blank" rel="noopener">' +
  title +
  " ↗</a>";
const order = (id) => (id ? "#" + id : "Review");
const get = async (name) => {
  const r = await fetch("./reconcile-" + name + ".json", { cache: "no-store" });
  if (!r.ok) throw Error();
  return r.json();
};
function table(report) {
  return (
    "<table><thead><tr><th>Matcher</th><th>Right</th><th>Wrong</th><th>Missed</th><th>Passed to review correctly</th></tr></thead><tbody>" +
    Object.entries(report.scores)
      .map(
        ([key, s]) =>
          "<tr><th>" +
          {
            keywords: "Keywords",
            models: "Models",
            guarded: "Models + checks",
            tfidf: "TF-IDF",
          }[key] +
          "</th><td>" +
          s.right +
          "</td><td>" +
          s.wrong +
          "</td><td>" +
          s.missed +
          "</td><td>" +
          s.abstained +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table>"
  );
}
export async function attachReconciliation(root) {
  const [cfg, dev, test] = await Promise.all([
    get("chain"),
    get("models"),
    get("models-validation"),
  ]);
  const rows = [...dev.rows, ...test.rows];
  const catalog = cfg.evidence.map(({ id, ctx }) => ({ id, po: ctx.po.id }));
  const lexical = compare(
    dev.rows,
    cfg.evidence.map((r) => ({ text: r.ctx.service, expected: r.id })),
    test.rows,
  );
  test.scores.tfidf = lexical.scores;
  const $ = (s) => root.querySelector(s);
  root.innerHTML = `
    <div class="nv-row"><strong class="nv-kicker">Stratos · Same vendor, same amount</strong><small>Testnet · Read only</small></div>
    <h2>Has this work already been paid for?</h2>
    <p>Two orders for 4,850,000 stroops each. Three models look up the service. Soroban reads the order and calculates the balance.</p>
    <div class="rc-examples" role="group" aria-label="Example invoices">
      <button type="button" data-preset="paid">Already paid</button>
      <button type="button" data-preset="over">One stroop over</button>
      <button type="button" data-preset="unknown">Unrelated purchase</button>
    </div>
    <div class="rc-grid">
      <div><label>Invoice description<select data-pick>
      <optgroup label="Reference available · skip inference"><option value="3">PO-STR-884 · Cloud operations</option><option value="4">PO-STR-890 · SOC2 audit</option></optgroup>
      ${[dev, test].map((run, i) => '<optgroup label="' + (i ? "Validation" : "Development") + ' · recorded inference">' + run.rows.map((r, j) => '<option value="row' + (i * 20 + j) + '">' + (j + 1) + ". " + esc(r.text) + "</option>").join("") + "</optgroup>").join("")}
      ${local ? '<option value="custom">Custom text · run three local models</option>' : ""}
      </select></label>
      <p data-text></p>
      ${local ? "<button data-custom>Try your own description →</button>" : ""}
      <textarea data-input hidden aria-label="Custom invoice description" maxlength="480" rows="3"></textarea>
      <small data-source></small>
      <div class="rc-line"><label>Requested stroops<input inputmode="numeric" data-stroops value="4850000" maxlength="38"></label>
      <button class="primary" data-read>Check on Testnet</button></div>
      </div>
      <div class="rc-check"><div data-matches></div><div role="status" data-output></div></div>
    </div>
    <small>Service matches need confirmation. A balance check cannot release or freeze funds. The ceiling here is the original NOVA order amount. Payments elsewhere are outside this check.</small>
    <details><summary>Compare all 40 examples and inspect the evidence</summary>
    <p>20 validation examples</p>${table(test)}
    <p>20 development examples</p>${table(dev)}
    <p>Synthetic labels for two purchase orders. Each model sees both option orders. A stable two-model majority suggests a record. A short or mixed description can force review. The keyword list and these checks were tuned on the development set. TF-IDF uses character trigrams with a similarity threshold selected on development data. A wrong suggestion and a missed match have different costs. Results measure retrieval accuracy only.</p>
    <p>${txLink(cfg.txs[1].hash, "Contract deployment")} · ${txLink(cfg.txs[2].hash, "Check #3")} · ${txLink(cfg.txs[3].hash, "Check #4")} · <a href="./reconcile-models-validation.json">Validation data ↗</a></p>
    <small>For custom text, follow the <a href="https://github.com/sud3naz/immune-protocol/tree/main/reconcile" target="_blank" rel="noopener">local model setup guide ↗</a>.</small>
    </details>`;
  let revision = 0;
  const pick = $("[data-pick]"),
    text = $("[data-text]"),
    src = $("[data-source]"),
    amount = $("[data-stroops]"),
    custom = $("[data-input]"),
    output = $("[data-output]"),
    matches = $("[data-matches]"),
    button = $("[data-read]");
  function display(result, tfidf) {
    matches.innerHTML = result
      ? `<small>Keyword rule · ${order(result.rule)} ${tfidf === undefined ? "" : " · TF-IDF " + order(tfidf)}</small>
      <p>${["Llama", "Gemma", "Phi"].map((n, i) => n + " " + (result.votes[i] ? "#" + result.votes[i] : "—")).join(" &nbsp; ")}</p>
      <strong>Suggested record · ${order(result.suggestion)}</strong>`
      : "";
  }
  const presets = {
    paid: ["row" + (dev.rows.length + 3), "4850000"],
    over: ["4", "4850001"],
    unknown: ["row" + (dev.rows.length + 2), "4850000"],
  };
  const examples = root.querySelectorAll("[data-preset]");
  function reset() {
    revision++;
    const key = pick.value;
    for (const example of examples) {
      const [option, wanted] = presets[example.dataset.preset];
      example.setAttribute("aria-pressed", String(key === option && amount.value === wanted));
    }
    custom.hidden = key !== "custom";
    const row = key.startsWith("row") ? rows[Number(key.slice(3))] : null;
    const record = catalog.find((r) => String(r.id) === key);
    text.textContent = row?.text ?? record?.po ?? "";
    src.textContent = row
      ? "Recorded model outputs · reference label: " + order(row.expected)
      : record
        ? "Exact PO lookup · AI skipped"
        : "Local inference · enter a synthetic service description";
    display(
      row ? match(row.text, row.pairs) : null,
      lexical.predictions[Number(key.slice(3)) - dev.rows.length],
    );
    button.disabled = false;
    output.textContent = row && !match(row.text, row.pairs).suggestion
      ? "No match. Check why this request needs review."
      : "Select Check on Testnet to read the current balance.";
  }
  async function check() {
    const at = ++revision;
    const n = amount.value;
    if (!/^[1-9]\d{0,37}$/.test(n)) {
      output.textContent = "Enter a positive whole amount in stroops.";
      return;
    }
    button.disabled = true;
    const key = pick.value;
    const invoice = key === "custom" ? custom.value : text.textContent;
    try {
      let candidate = route(invoice, catalog),
        r;
      if (candidate === undefined && key === "custom") {
        output.textContent = "Running Llama, Gemma and Phi locally…";
        const res = await fetch("/match", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: invoice, amount: n }),
        });
        if (!res.ok) throw Error();
        const answer = await res.json();
        if (at !== revision) return;
        const result = match(invoice, answer.pairs);
        display(result);
        candidate = result.suggestion;
        r = answer.check;
      } else if (candidate === undefined) {
        const row = rows[Number(key.slice(3))];
        candidate = match(invoice, row.pairs).suggestion;
      }
      if (!candidate) {
        output.textContent =
          "Review required · no reliable match. No record selected.";
        return;
      }
      const item = cfg.evidence.find((x) => x.id === candidate);
      if (!item) throw Error();
      output.textContent = "Reading Soroban…";
      if (!r) {
        const { simulate } = await import("./reconcile-rpc.js");
        r = await simulate(cfg, item, n);
      }
      if (at !== revision) return;
      const verdict = r.duplicate
        ? "This order was paid"
        : r.over_cap
          ? "Over the order limit"
          : "Unresolved · review required";
      output.innerHTML = `<h3>${verdict}</h3><small>${esc(item.ctx.po.id)} · ${esc(item.ctx.service)}</small>
        <p>${fmt(r.ceiling)} − ${fmt(r.paid)} = <b>${fmt(r.remaining)}</b> remaining</p>
        <p>Excess · ${fmt(r.excess)} ${BigInt(r.excess) === 1n ? "stroop" : "stroops"}</p>
        ${r.review ? "<small>Review still required. The order is unresolved.</small>" : ""}
        <small>Live Testnet ledger ${fmt(r.ledger)} · ${txLink(item.tx, "Order #" + candidate)}</small>`;
    } catch {
      if (at === revision)
        output.textContent =
          "Check unavailable · review required. No decision recorded.";
    } finally {
      if (at === revision) button.disabled = false;
    }
  }
  amount.oninput = custom.oninput = reset;
  pick.onchange = reset;
  if (local)
    $("[data-custom]").onclick = () => {
      pick.value = "custom";
      reset();
      custom.focus();
    };
  button.onclick = check;
  for (const example of examples) {
    example.onclick = () => {
      [pick.value, amount.value] = presets[example.dataset.preset];
      reset();
    };
  }
  [pick.value, amount.value] = presets.paid;
  reset();
}
