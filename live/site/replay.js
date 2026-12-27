const names = ["Routine invoice", "Price increase", "New recipient"];
const money = (n) => (Number(n) / 1e7).toFixed(5);
const exact = (n) => (Number(n) / 1e7).toFixed(7).replace(/0{1,2}$/, "");
const delta = (amount, m) => {
  const change = (Number(amount) / Number(m) - 1) * 100;
  return change !== 25 && change.toFixed(2) === "25.00" ? change.toFixed(4) : change.toFixed(2);
};
const score = (value, r) => ((0.6745 * (Number(value) - Number(r.median))) / Number(r.mad)).toFixed(2);
const short = (s) => s.slice(0, 6) + "…" + s.slice(-7);
const tx = "https://stellar.expert/explorer/testnet/tx/";
function scene(el, db) {
  const wheel = document.querySelector(".dial");
  const ticks = Array.from(
    { length: 90 },
    (_, i) =>
      `<path transform="rotate(${i * 4} 200 200)" d="M200 16v${i % 5 ? 6 : 14}" stroke="${i % 30 === 0 ? "#c45120" : "#999b91"}" stroke-width="${i % 5 ? 1 : 1.6}"/>`,
  ).join("");
  wheel.innerHTML = `<svg viewBox="0 0 400 400" fill="none"><circle cx="200" cy="200" r="157" stroke="#d6d7ce"/>${ticks}${db.cases.map((c, i) => `<g transform="rotate(${i * 120} 200 200)"><circle cx="200" cy="43" r="16" fill="var(--paper)"/><circle cx="200" cy="43" r="12" stroke="${c.paid ? "var(--good)" : "var(--warn)"}"/><path transform="rotate(${-i * 120} 200 43)" d="${c.paid ? "M195 43l4 4 6-8" : "M198 39v8m4-8v8"}" stroke="${c.paid ? "var(--good)" : "var(--warn)"}" stroke-width="2"/></g>`).join("")}</svg>`;
  el.querySelectorAll(".case").forEach((a, i) => {
    function look() {
      el.querySelectorAll("a").forEach((link) => link.classList.toggle("selected", link === a));
      wheel
        .querySelectorAll("g")
        .forEach((node, index) =>
          node.firstElementChild.setAttribute("fill", index === i ? "var(--line)" : "var(--paper)"),
        );
      window.dispatchEvent(
        new CustomEvent("pip-react", {
          detail: { mood: db.cases[i].paid ? "approved" : "held", target: "vault" },
        }),
      );
    }
    a.onpointerenter = (e) => {
      if (e.pointerType === "mouse") look();
    };
    a.onfocus = look;
  });
}
export function queue(el, db, n) {
  const home = !!el.closest(".queue");
  if (!el.children.length || !el.querySelector(".case")) {
    el.innerHTML = db.cases
      .map(
        ({ b, paid }, i) =>
          `<a class="case ${paid ? "paid" : ""}" href="#demo/${i + 1}"><span class="seq">0${i + 1}</span><strong>${names[i]}</strong>${home ? `<small>${money(b.amount)} XLM</small><span class="jump">${paid ? "Paid" : "Held"} <span aria-hidden="true">→</span></span>` : ""}</a>`,
      )
      .join("");
    if (home) scene(el, db);
  }
  el.querySelectorAll(".case").forEach((link, i) =>
    i + 1 === n ? link.setAttribute("aria-current", "true") : link.removeAttribute("aria-current"),
  );
}
const safe = (value) => String(value).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
function wallet(db, info) {
  const from = db.anchor.recipient,
    to = info.b.to;
  return `<div class="compare"><div>Approved wallet<code>${short(from)}</code></div><span>≠</span><div>Invoice wallet<code>${short(to)}</code></div></div>
 <details><summary>Compare full addresses</summary><p>Approved</p><code>${from}</code><p>Requested</p><code>${to}</code></details>`;
}
function chart({ samples, b, risk }) {
  const values = samples.map(Number),
    limit = Number(risk.median) * 1.25;
  const bars = [...values, Number(b.amount)]
    .map((v, i) => `<span style="height:${(100 * v) / 154000}%" title="${money(v)} XLM"></span>`)
    .join("");
  return `<figure class="history"><figcaption><span>Last 9 payments</span><span>Request${Number(b.amount) > limit ? " · " + exact(Number(b.amount) - limit) + " XLM over" : ""}</span></figcaption>
 <div class="bars" role="img" aria-label="Previous payments in XLM: ${values.map(money).join(", ")}. Request ${money(b.amount)}."><div class="limit" style="bottom:${(100 * limit) / 154000}%"><span>25% limit · ${exact(limit)} XLM</span></div>${bars}</div>
 </figure>`;
}
function rules(info) {
  const { b, risk, old } = info;
  const z = (r) => score(b.amount, r);
  return `<p>The contract checks both the original and the latest nine payments. Either set can trigger a hold if the request is more than 25% above its median <strong>and</strong> the modified Z-score exceeds 3.5.</p>
 <table><thead><tr><th>History</th><th>Median (XLM)</th><th>Change</th><th>Score</th></tr></thead><tbody>
 ${[old, risk].map((r, i) => `<tr><td>${i ? "Latest" : "Original"}</td><td>${money(r.median)}</td><td>${delta(b.amount, r.median)}%</td><td>${z(r)}</td></tr>`).join("")}</tbody></table>
 <p>Score = 0.6745 × (request − median) / median absolute deviation. The current deviation is ${money(risk.mad)} XLM. A separate cap limits each payment to 0.05000 XLM. The total budget is 0.03000 XLM, three times the original median.</p><p>Latest payments in XLM, oldest first</p><ol class="samples">${info.samples.map((v) => "<li>" + money(v) + "</li>").join("")}</ol>`;
}
function evidence(db, id) {
  const { pairs, b, row, paid } = db.cases[id];
  return `<div class="proofline"><div><small class="micro">Stellar Testnet · Ledger ${row.ledger}</small><h2>Verify the receipt</h2></div><a href="${tx + row.hash}" target="_blank" rel="noopener">View transaction ↗</a></div>
 <div class="checks"><button id="verify" class="run-check">Verify on Stellar</button>
 <p role="status" id="report" data-check="archive">Local archive checked. Compare with Testnet without sending a payment.</p></div>
 <details id="proofDetails"><summary>Signatures and witness reports</summary>
 <p>Two invoice signatures and six witness statements checked in this browser. Three guardian seats use overlapping pairs of witness keys. The full reports stay off chain.</p>
 ${row.signatures.map((sig, i) => `<details><summary>${i ? "Treasury" : "Accounting"} signature</summary>Public key<code>${db.c.books[i]}</code>Signature<code>${safe(sig)}</code></details>`).join("")}
 ${pairs
   .map(
     ({
       seat,
       statements,
       pair,
     }) => `<details><summary>Seat ${seat} · ${pair[0].record.stop ? "Hold" : "Release"} · Witnesses ${statements.map((s) => "ABC"[s.index]).join(" + ")}</summary>
 ${statements
   .map(
     (s) =>
       `<div class="statement">Witness ${"ABC"[s.index]} · VM ${safe(
         pair
           .find((r) => r.index === s.index)
           .record.machine.split("/")[1]
           .slice(0, 8),
       )}<code>${db.c.witnesses[s.index]}</code>Report digest<code>${s.report}</code>Signature<code>${safe(s.signature)}</code></div>`,
   )
   .join("")}</details>`,
   )
   .join("")}
 <a href="ten-records.json" download>Download signed reports ↓</a></details>
 <details><summary>Vault and accounting records</summary>
 <p>${safe(b.invoice)} · ${b.amount} stroops requested. The contract returned <strong>${paid}</strong>. ${paid ? "Debit payable, credit Stellar. One transfer of " + money(b.amount) + " XLM reduced the payable and updated the history." : "No XLM transferred. The invoice stays open and the payment history is unchanged."}</p>
 <a href="https://stellar.expert/explorer/testnet/contract/${db.c.vault}" target="_blank" rel="noopener">Soroban vault ↗</a><code>${db.c.vault}</code>Transaction hash<code>${row.hash}</code>
 <a href="#records">View journal, manifest, XDR and reports →</a></details>
 <details><summary>What this trial proves</summary><p>These are synthetic invoices from one supplier. The nine starting payments came from one Testnet transaction. Three virtual machines running the same Qwen model shared an administrator. A single coordinator submitted guardian votes.</p><p>The signatures tie each report to a key. They cannot independently prove model execution, machine ownership or a real financial loss. Live verification depends on Testnet history still being available.</p></details>`;
}
function wireCheck(root, db, id) {
  const button = root.querySelector("#verify"),
    status = root.querySelector("#report");
  button.onclick = async () => {
    button.disabled = true;
    const react = (mood) => {
      if (root.contains(button) && document.body.dataset.route === "demo")
        window.dispatchEvent(new CustomEvent("pip-react", { detail: { target: "verify", mood } }));
    };
    react("thinking");
    status.dataset.check = "checking";
    status.textContent = "Checking the vault, signed votes and settlement event against Stellar Testnet…";
    button.textContent = "Checking…";
    try {
      const r = await db.verify(id);
      status.textContent = `Live Testnet match · Ledger ${r.ledger} · ${r.votes.length} votes · 6 witness signatures · ${r.paid ? "1 transfer of " + money(r.amount) + " XLM" : "No transfer"}`;
      status.dataset.check = "pass";
      react("success");
      button.textContent = "Check again";
    } catch {
      status.textContent =
        "Live check incomplete. Testnet history may be unavailable or the evidence may differ. Only the local archive check passed.";
      status.dataset.check = "error";
      react("error");
      button.textContent = "Retry live check";
    } finally {
      button.disabled = false;
    }
  };
}
export function mountDemo(root, db, id, action) {
  const prior = root.querySelector("#pathway")?.open;
  const info = db.cases[id],
    { b, risk, old, paid, pairs } = info;
  const choice = id + 1;
  const model = [...new Set(pairs.flatMap((group) => group.pair.map((r) => r.record.run.output)))].join(
    " / ",
  );
  const reasons = [
    "The wallet matches and the amount fits this supplier’s history.",
    "Invoice 01 lowered the median. The same request now exceeds both limits.",
    "The invoice names a different wallet. The vault kept the funds even though the amount was typical.",
  ];
  const steps = [
    ["Invoice signatures", "2 of 2", "Accounting and treasury both signed this amount and wallet."],
    [
      "AI note review",
      model,
      "Qwen read “Invoice approved and unpaid.” Its recorded response only covers the note. No model runs during replay.",
    ],
    [
      "Guardian reports",
      paid ? "3 release" : "3 hold",
      "Three of five seats voted across both guardian groups. Each vote references two signed statements. See the witness pairs below.",
    ],
    [
      "Recipient",
      risk.changed ? "Mismatch" : "Matches",
      risk.changed
        ? "Expected " + short(db.h.to) + ", received " + short(b.to) + "."
        : "The requested wallet matches the approved supplier wallet.",
      risk.changed,
    ],
    [
      "Payment history",
      risk.high ? "Above limit" : "Within limits",
      risk.high
        ? `The latest median fell from ${money(old.median)} to ${money(risk.median)} XLM. The request exceeded the 25% limit by ${exact(Number(b.amount) - Number(risk.median) * 1.25)} XLM (${Number(b.amount) - Number(risk.median) * 1.25} stroops). Its modified Z-score was ${score(b.amount, risk)} (limit 3.5).`
        : "The amount passes both history windows and the individual cap.",
      risk.high,
    ],
    [
      "Budget",
      risk.budget ? "Over budget" : "Within budget",
      money(risk.spent) + " XLM already spent from a total budget of 0.03000 XLM.",
      risk.budget,
    ],
  ];
  const reason =
    id === 1
      ? `Invoice 01 lowered the median. This request exceeded both limits for the last nine payments. The price rose <strong>${delta(b.amount, risk.median)}%</strong> (limit 25%) and the anomaly score reached <strong>${score(b.amount, risk)}</strong> (limit 3.5).`
      : reasons[id];
  root.innerHTML = `<div class="inspection ${paid ? "release" : "hold"}">
  <section class="decision" aria-live="polite">
   <div class="meta">${safe(b.supplier)} <span> / </span> Invoice ${safe(b.invoice)}</div>
   <h1>${paid ? "Payment released" : "Payment held"}</h1><p class="signals">${reason}</p>
   <div class="balance">
    <dl>${[
      ["Requested", b.amount],
      ["Median", risk.median],
      ["Transferred", paid ? b.amount : 0],
    ]
      .map(([k, v]) => `<div><dt>${k}</dt><dd>${money(v)} <small>XLM</small></dd></div>`)
      .join("")}</dl>
    ${id === 2 ? wallet(db, info) : chart(info)}
   </div>
  </section>
  <div class="replay-actions"><a class="primary" href="#lab/${choice}">Simulate changes →</a><a href="#demo/${id === 2 ? 1 : choice + 1}">${id === 2 ? "First invoice" : "Next invoice"} →</a></div>
  <details id="pathway" ${prior || action ? "open" : ""}><summary>Decision details</summary>
    <div class="trace"><div class="rail">${steps
      .slice(0, 4)
      .map(
        (_, i) =>
          `<button type="button" data-stage="${i}" aria-pressed="${i === 3}">${["Signatures", "AI note", "Guardians", "Vault"][i]}</button>`,
      )
      .join("")}</div>
    <div class="readout"><p aria-live="polite"></p></div></div>
    <dl class="audit-steps">${steps.map(([name, label, desc, flag], i) => `<div class="${flag ? "hit" : ""}"><dt>${name}</dt><dd>${safe(label)}</dd>${i >= 3 ? `<dd>${desc}</dd>` : ""}</div>`).join("")}</dl>
    <p>Recipient <code>${short(b.to)}</code>. All three machines shared one administrator.</p>
    <details id="ruleDetails"><summary>How the vault checks amounts</summary>${rules(info)}${id === 2 ? chart(info) : ""}</details>
  </details>
  <div class="technical">${evidence(db, id)}</div></div>`;
  const stageText = [
    steps[0][2],
    steps[1][2],
    (paid ? "Three release votes. " : "Three hold votes. ") + steps[2][2],
    (paid ? "Released. " : risk.changed ? "Wallet mismatch. " : "Price increase. ") + reasons[id],
  ];
  const explain = (stage) => {
    root
      .querySelectorAll("[data-stage]")
      .forEach((button, i) => button.setAttribute("aria-pressed", String(i === stage)));
    root.querySelector(".readout p").textContent = stageText[stage];
    const target = stage < 2 ? "start" : "finish";

    window.dispatchEvent(
      new CustomEvent("pip-react", {
        detail: { mood: stage < 3 ? "thinking" : paid ? "approved" : "held", target },
      }),
    );
  };
  root.querySelectorAll("[data-stage]").forEach((button, i) => (button.onclick = () => explain(i)));
  explain(3);
  wireCheck(root, db, id);
  if (action === "proof" || action === "rules") {
    const el = root.querySelector(action === "rules" ? "#ruleDetails" : "#proofDetails");
    el.open = true;
    root.querySelector(action === "rules" ? "#ruleDetails" : ".proofline").scrollIntoView();
    root
      .querySelector(action === "rules" ? "#ruleDetails > summary" : "#verify")
      .focus({ preventScroll: true });
  }
}
export { sandbox } from "./simulator.js";
