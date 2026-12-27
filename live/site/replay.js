const names = ["Routine invoice", "Price increase", "New recipient"];
const money = (n) => (Number(n) / 1e7).toFixed(5);
const exact = (n) => {
  const digits = BigInt(n).toString().padStart(8, "0");
  return digits.slice(0, -7) + "." + digits.slice(-7);
};
const delta = (amount, m) => {
  const change = (Number(amount) / Number(m) - 1) * 100;
  return change !== 25 && change.toFixed(2) === "25.00" ? change.toFixed(4) : change.toFixed(2);
};
const score = (value, r) => ((0.6745 * (Number(value) - Number(r.median))) / Number(r.mad)).toFixed(2);
const short = (s) => s.slice(0, 6) + "…" + s.slice(-7);
const tx = "https://stellar.expert/explorer/testnet/tx/";
export function queue(el, db, n) {
  const home = !!el.closest(".queue");
  if (!el.children.length || !el.querySelector(".case")) {
    el.innerHTML = db.cases
      .map(
        ({ b, paid }, i) =>
          `<a class="case ${paid ? "paid" : ""}" href="#demo/${i + 1}"><span class="seq">0${i + 1}</span><strong>${names[i]}</strong>${home ? `<small>${money(b.amount)} XLM</small><span class="jump">${paid ? "Paid" : "Held"} <span aria-hidden="true">→</span></span>` : ""}</a>`,
      )
      .join("");
  }
  el.querySelectorAll(".case").forEach((link, i) =>
    i + 1 === n ? link.setAttribute("aria-current", "true") : link.removeAttribute("aria-current"),
  );
}
const safe = (value) => String(value).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const ceiling = (r) => (5n * r.median) / 4n;
const react = (mood, target) =>
  window.dispatchEvent(new CustomEvent("pip-react", { detail: { mood, target } }));

function medianChange(db) {
  const first = db.cases[0].risk, next = db.cases[1].risk;
  return `<h2>Supplier median <small>Last 9 payments · XLM</small></h2>
    <div class="shift"><div>Before invoice 01<strong>${money(first.median)}</strong></div>
      <span aria-hidden="true">→</span><div>After invoice 01<strong>${money(next.median)}</strong></div></div>
    <p>This payment replaced the oldest payment of ${money(db.cases[0].samples[0])} XLM.
    The 25% price threshold fell from ${exact(ceiling(first))} to ${exact(ceiling(next))} XLM.</p>`;
}

function wallets(db, info) {
  const keys = [db.anchor.recipient, info.b.to];
  const labels = ["Approved wallet", "Requested wallet"];
  return `<h2>Recipient mismatch</h2>
    <div class="wallets">${keys.map((key, i) =>
      `<div>${labels[i]}<code>${short(key)}</code></div>`).join('<span aria-hidden="true">≠</span>')}</div>
    <details><summary>Compare full addresses</summary>
    <p>Underlined characters differ.</p>
    ${keys.map((key, i) => `<div class="keyline">${labels[i]}
      <button type="button" data-copy="${i}" aria-label="Copy ${labels[i].toLowerCase()}">Copy</button></div>
      <code class="full-key">${key.match(/.{1,4}/g).map((group, k) =>
        `<span>${[...group].map((c, j) =>
          c === keys[1 - i][4 * k + j] ? safe(c) : `<u>${safe(c)}</u>`).join("")}</span>`).join("")}</code>`).join("")}
    <p role="status" class="copy-status"></p></details>`;
}

function wireWallets(root) {
  root.querySelectorAll("[data-copy]").forEach((button) => {
    button.onclick = async () => {
      const key = button.parentElement.nextElementSibling;
      const status = root.querySelector(".copy-status");
      try {
        await navigator.clipboard.writeText(key.textContent);
        status.textContent = (button.dataset.copy === "0" ? "Approved" : "Requested") + " wallet copied.";
      } catch {
        window.getSelection()?.selectAllChildren(key);
        status.textContent = "Clipboard unavailable. Copy the selected address manually.";
      }
    };
  });
}

function price(info) {
  const windows = [info.old, info.risk];
  const amount = BigInt(info.b.amount);
  const limits = windows.map(ceiling);
  return `<h2>Price threshold <small>25% above median · XLM</small></h2>
    <div class="windows" role="group" aria-label="Compare history before and after invoice 01">
      ${windows.map((r, i) => `<button type="button" data-window="${i}" aria-pressed="${i === 1}"
        aria-label="${i ? "After" : "Before"} invoice 01, limit ${exact(limits[i])} XLM, request ${delta(amount, r.median)}% above median">
        ${i ? "After" : "Before"} invoice 01
        <span>${exact(limits[i])} <small>+${delta(amount, r.median)}%</small></span>
      </button>`).join("")}
    </div>
    <div class="scale" aria-hidden="true">
      <span class="marker">Request</span><span class="interval"></span><span class="threshold">Limit</span>
    </div>
    <div role="status" aria-atomic="true" class="comparison"></div>`;
}

function wirePrice(root, info) {
  const chart = root.querySelector(".visual");
  const buttons = chart.querySelectorAll("[data-window]");
  // Keep the request fixed between the two threshold positions (18% and 82%).
  const amount = BigInt(info.b.amount);
  const latest = ceiling(info.risk);
  const span = Number(ceiling(info.old) - latest);
  const position = 0.18 + 0.64 * Number(amount - latest) / span;
  chart.querySelector(".scale").style.setProperty("--request", String(position));
  function show(index) {
    const r = index ? info.risk : info.old;
    const gap = amount - ceiling(r);
    // Compare this window alone. risk.high includes both windows and the payment cap.
    const increase = amount - r.median;
    const fails = gap > 0n && 6745n * increase > 35000n * r.mad;
    chart.dataset.history = index ? "latest" : "original";
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
    chart.querySelector(".comparison").innerHTML =
      `<strong>${gap < 0n ? -gap : gap} stroops ${gap > 0n ? "over" : "below"}</strong>
      <span>Modified Z-score <b>${score(amount, r)}</b> &gt; 3.5</span>
      <span class="period-result">${index ? "After" : "Before"} 01 · Price check ${fails ? "fails" : "passes"}</span>`;
  }
  buttons.forEach((button, i) => button.onclick = () => {
    show(i);
    react(i ? "held" : "thinking", "finish");
  });
  show(1);
}

function rules(db, info) {
  const { b, old, risk } = info;
  return `<p>The vault checks the original nine payments and the latest nine before this request.
    Either history triggers a hold when the increase exceeds 25% <strong>and</strong>
    the modified Z-score exceeds 3.5 in that same history.</p>
    <table aria-label="Price checks for this request"><thead><tr>
    <th>History</th><th>Median (XLM)</th><th>Change</th><th>Score</th></tr></thead><tbody>
    ${[old, risk].map((r, i) => `<tr><th scope="row">${i ? "Latest" : "Original"}</th>
    <td>${money(r.median)}</td><td>${delta(b.amount, r.median)}%</td><td>${score(b.amount, r)}</td></tr>`).join("")}
    </tbody></table>
    <p>Modified Z-score = 0.6745 × (request − median) / median absolute deviation.
    The deviation was ${money(old.mad)} XLM originally and ${money(risk.mad)} XLM in the latest history.</p>
    <p>The recipient must match the supplier record. Each payment is capped at 0.05000 XLM.
    Before this request, the vault had spent ${money(risk.spent)} of ${money(3n * old.median)} XLM
    (three times the original median).</p>
    ${info === db.cases[0] ? '<a href="#lab/1">Try a different amount for invoice 01 →</a>' : ""}
    <details><summary>Payment history · XLM</summary>
    <table><thead><tr><th>Oldest first</th><th>Original</th><th>Latest</th></tr></thead>
    <tbody>${db.anchor.samples.map((v, i) =>
      `<tr><th scope="row">${i + 1}</th><td>${money(v)}</td><td>${money(info.samples[i])}</td></tr>`).join("")}
    </tbody></table></details>`;
}
function evidence(db, id) {
  const info = db.cases[id];
  const { pairs, b, row, paid } = info;
  return `<section class="technical" aria-label="Evidence">
    <div class="proofline"><h2>Payment evidence</h2><small>Stellar Testnet · Ledger ${row.ledger}</small></div>
    <div class="checks">
      <button type="button" id="verify">Verify on Stellar</button>
      <p role="status" id="report" data-check="archive">Archived copy · Checked locally. Live verification reads Testnet without sending a payment.</p>
    </div>
    <details id="ruleDetails"><summary>Payment rules</summary>${rules(db, info)}</details>
    <details id="proofDetails"><summary>Signatures</summary>
      <p>Accounting and treasury signed the invoice amount and destination. Both signatures passed the local check.</p>
      ${row.signatures.map((sig, i) => `<details><summary>${i ? "Treasury" : "Accounting"} signature</summary>
      Public key<code>${db.c.books[i]}</code>Signature<code>${safe(sig)}</code></details>`).join("")}
      <a href="bills10.json" download>Download invoices (JSON) ↓</a>
    </details>
    <details><summary>Guardian reports</summary>
      <p>Three of five seats voted to ${paid ? "release" : "hold"} this payment.
      Each used two signed statements from overlapping witness pairs. All six were checked locally.
      Qwen reviewed only the note “Invoice approved and unpaid.” Replay uses the recorded response.</p>
      ${pairs.map(({ seat, statements, pair }) => `<details>
      <summary>Seat ${seat} · ${pair[0].record.stop ? "Hold" : "Release"} · Witnesses ${statements.map(s => "ABC"[s.index]).join(" + ")}</summary>
      ${statements.map(s => `<div class="statement">Witness ${"ABC"[s.index]} · VM ${safe(
        pair.find(r => r.index === s.index).record.machine.split("/")[1].slice(0, 8)
      )}<code>${db.c.witnesses[s.index]}</code>Report digest<code>${s.report}</code>Signature<code>${safe(s.signature)}</code></div>`).join("")}
      </details>`).join("")}
      <a href="ten-records.json" download>Download signed reports (JSON) ↓</a>
    </details>
    <details><summary>Transaction</summary>
      <a href="${tx + row.hash}" target="_blank" rel="noopener">View transaction on Stellar Expert ↗</a><code>${row.hash}</code>
      <a href="https://stellar.expert/explorer/testnet/contract/${db.c.vault}" target="_blank" rel="noopener">Soroban vault ↗</a><code>${db.c.vault}</code>
      Requested wallet<code>${b.to}</code>
    </details>
    <details><summary>Accounting records</summary>
      <p>${safe(b.invoice)} · ${b.amount} stroops requested. The contract returned <strong>${paid}</strong>.
      ${paid ? "Debit payable, credit Stellar. One transfer of " + money(b.amount) + " XLM reduced the payable and updated the history." :
        "No XLM transferred. The invoice stays open and the payment history is unchanged."}</p>
      <a href="#records">View journal, manifest and XDR →</a>
    </details>
    <details><summary>Limitations</summary>
      <p>These synthetic invoices cover one supplier. The nine starting payments came from one Testnet transaction.
      Three virtual machines ran the same Qwen model under one administrator. A single coordinator submitted the votes.</p>
      <p>Signatures tie each report to a key. They cannot independently prove model execution, machine ownership or real losses.
      Full reports stay off chain. Live verification depends on Testnet history still being available.</p>
    </details>
  </section>`;
}

// Only explicit comparison failures from the audit are evidence of a mismatch.
// A missing ledger, an expired record or a failed RPC cannot establish one.
const conflicts = new Set([
  "Mismatch", "Build mismatch", "Gate mismatch", "Qualification mismatch", "Chain evidence mismatch",
  "Policy mismatch", "Book mismatch", "Enrollment mismatch", "Risk disagreement", "Weight mismatch",
  "Operator or calculation mismatch", "Wrong settlement", "Wrong transaction", "Wrong payment order",
  "Wrong invoice", "Unexpected transfer", "Transfer mismatch", "Payment sample mismatch",
]);

function wireCheck(root, db, id) {
  const button = root.querySelector("#verify");
  const status = root.querySelector("#report");
  function update(state, text, label, mood) {
    status.dataset.check = state;
    status.textContent = text;
    button.textContent = label;
    button.disabled = state === "checking";
    if (root.contains(button) && document.body.dataset.route === "demo") react(mood, "verify");
  }
  button.onclick = async () => {
    update("checking", "Checking the vault, votes and settlement against Stellar Testnet…", "Checking…", "thinking");
    try {
      const r = await db.verify(id);
      update("pass", `Verified on Stellar Testnet · Ledger ${r.ledger} · ${r.votes.length} votes · 6 witness signatures · ${r.paid ? "1 transfer of " + money(r.amount) + " XLM" : "No transfer"}`, "Check again", "success");
    } catch (error) {
      if (conflicts.has(error?.message)) {
        update("error", "Mismatch · Testnet evidence conflicts with the archived copy. Review the transaction and reports.", "Retry live check", "error");
      } else {
        update("unavailable", "Unavailable · The live check could not finish. Only the archived copy was checked locally.", "Retry live check", "error");
      }
    }
  };
}

function openEvidence(root, action) {
  const rules = action === "rules";
  const el = root.querySelector(rules ? "#ruleDetails" : "#proofDetails");
  el.open = true;
  root.querySelector(rules ? "#ruleDetails" : ".proofline").scrollIntoView();
  root.querySelector(rules ? "#ruleDetails > summary" : "#verify").focus({ preventScroll: true });
}

export function mountDemo(root, db, id, action) {
  const deepLink = action === "proof" || action === "rules";
  const fromNext = root.querySelector(".replay-actions [data-follow]")?.hash === "#demo/" + (id + 1);
  // Opening evidence for this receipt should not reset an ongoing verification.
  if (deepLink && root.querySelector(`.inspection[data-invoice="${id}"]`)) {
    openEvidence(root, action);
    return;
  }
  const info = db.cases[id];
  const { b, paid, risk, pairs } = info;
  const model = [...new Set(pairs.flatMap(group => group.pair.map(r => r.record.run.output)))].join(" / ");
  const choice = id + 1;
  const reasons = [
    "The vault paid the approved supplier. This payment lowered the median used to check invoice 02.",
    "The Z-score exceeded 3.5 in both periods. The price increase crossed 25% only after invoice 01 lowered the median.",
    "Both signatures were valid, but the invoice named a different wallet from the one on file. No funds moved.",
  ];
  const destination = id === 0 ? "#demo/2" : "#lab/" + choice;
  const cta = ["See invoice 02", "Try another amount", "Try another wallet"][id];
  root.innerHTML = `<div data-invoice="${id}" class="inspection ${paid ? "release" : "hold"}">
    <section class="decision" aria-label="Payment decision">
      <div class="intro" aria-live="polite">
        <div class="meta">${safe(b.supplier)} · Invoice ${safe(b.invoice)}</div>
        <h1 tabindex="-1" aria-label="Invoice 0${choice}, requested ${exact(b.amount)} XLM">${exact(b.amount)} <small>XLM</small></h1>
        <div class="verdict">AI note review <b>${safe(model === "ALLOW" ? "Allow" : model)}</b>
          <span aria-hidden="true">→</span> Vault <strong>${paid ? "Paid" : "Held"}</strong></div>
        <p>${reasons[id]}</p>
      </div>
      <div class="visual">${id === 0 ? medianChange(db) : id === 1 ? price(info) : wallets(db, info)}</div>
      <div class="replay-actions"><a class="primary" href="${destination}">${cta} →</a>
        <a href="#demo/${choice}/proof">View evidence</a></div>
      <dl class="outcome" aria-label="Recorded decision${id === 1 ? " after invoice 01" : ""}">${[
        ["Recipient", risk.changed ? "Mismatch" : "Match", risk.changed],
        ...(id === 1 ? [] : [["Price check", risk.high ? "Failed" : "Passed", risk.high]]),
        ["Budget", risk.budget ? "Exceeded" : "Passed", risk.budget],
        ["Transferred", money(paid ? b.amount : 0) + " XLM"],
      ].map(([label, value, hit]) => `<div><dt>${label}</dt><dd${hit ? ' class="hit"' : ""}>${value}</dd></div>`).join("")}</dl>
    </section>
    ${evidence(db, id)}
  </div>`;
  if (id === 1) wirePrice(root, info);
  if (id === 2) wireWallets(root);
  if (id === 0) {
    const next = root.querySelector(".replay-actions .primary");
    next.onclick = (event) => {
      if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) next.dataset.follow = "";
    };
  }
  wireCheck(root, db, id);
  react(paid ? "approved" : "held", "finish");
  const link = root.querySelector(".replay-actions a:last-child");
  link.onclick = (event) => {
    if (link.hash === location.hash && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      openEvidence(root, "proof");
    }
  };
  if (deepLink) openEvidence(root, action);
  else if (fromNext) {
    // The router can focus the invoice tabs synchronously when they were off screen.
    const heading = root.querySelector("h1");
    queueMicrotask(() => heading.focus({ preventScroll: true }));
  }
}
export { sandbox } from "./simulator.js";
