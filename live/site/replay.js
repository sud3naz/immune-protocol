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
const drawing = (i) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"><path d="' +
  ["M3 12L9 18 21 6", "M2 18L9 11 13 15 22 5 M14 5H22V13", "M3 7H20V20H3V5L16 3V7 M21 11H15V16H21Z"][i] +
  '"/></svg>';
function scene(el, db) {
  const visual = document.querySelector("#outcome"),
    cta = document.querySelector(".pitch .primary"),
    wheel = document.querySelector(".dial");
  let current = -1;
  function show(index) {
    if (current === index) return;
    current = index;
    const c = db.cases[index],
      n = index + 1;
    visual.hidden = false;
    visual.classList.toggle("paid", c.paid);
    visual.innerHTML =
      '<span class="symbol">' +
      drawing(index) +
      "</span><div><small>0" +
      n +
      " · AI NOTE " +
      safe(c.pairs[0].pair[0].record.run.output) +
      "</small><strong>" +
      (c.paid ? "Released" : "Held") +
      " · " +
      money(c.paid ? c.b.amount : 0) +
      " XLM sent</strong></div><span>↗</span>";
    visual.href = cta.href = "#demo/" + n;
    cta.innerHTML = "View invoice 0" + n + " <span>↗</span>";
    document.querySelector(".pitch .btn").href = "#lab/" + n;
    wheel.style.transform = "rotate(" + [-42, 0, 48][index] + "deg)";
    el.querySelectorAll("a").forEach((link, i) => link.classList.toggle("selected", i === index));
    window.dispatchEvent(
      new CustomEvent("pip-react", { detail: { mood: c.paid ? "approved" : "held", target: "vault" } }),
    );
  }
  el.querySelectorAll(".case").forEach((a, i) => {
    a.onpointerenter = (e) => {
      if (e.pointerType === "mouse") show(i);
    };
    a.onfocus = () => show(i);
  });
  show(1);
}
export function queue(el, db, n) {
  if (!el.querySelector(".case"))
    el.innerHTML = db.cases
      .map(
        ({ b }, i) =>
          `<a class="case ${i === 0 ? "paid" : ""}" href="#demo/${i + 1}">${drawing(i)}<strong>${names[i]}</strong><small>${money(b.amount)} XLM</small><span class="jump">${i === 0 ? "Paid" : "Held"} <span aria-hidden="true">→</span></span></a>`,
      )
      .join("");
  if (el.closest(".queue")) scene(el, db);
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
function chart(info) {
  const { samples, b, risk } = info,
    values = samples.map(Number),
    m = Number(risk.median),
    v = Number(b.amount),
    limit = m * 1.25;
  const line = (y) => Math.round(15 + ((136000 - y) * 116) / 56000);
  const path = values.map((x, i) => (i ? "L" : "M") + (10 + 37 * i) + " " + line(x)).join(" ");
  const lo = Math.min(...values),
    hi = Math.max(...values);
  return `<figure class="history">
 <figcaption><strong>Payment history</strong><span>9 paid · 1 request</span></figcaption>
 <svg viewBox="0 0 390 160" role="img" aria-label="Paid range ${money(lo)} to ${money(hi)} XLM. Requested ${money(v)} XLM. The 25% line is ${exact(limit)} XLM.">
 ${v > limit ? `<text x="362" y="${line(v) - 15}" text-anchor="end" fill="currentColor">${v - limit} stroops above limit</text>` : ""}
 <rect x="0" y="${line(hi)}" width="325" height="${line(lo) - line(hi)}" fill="#34464c"/>
 <path d="M0 ${line(limit)}H390" stroke="#ff905d" stroke-dasharray="4 4"/>

 <path d="M0 ${line(m)}H325" stroke="#827c72" stroke-dasharray="2 3"/>
 <path d="${path}" stroke="#89bcf4" stroke-width="1.8" fill="none"/>
 ${values.map((x, i) => `<circle cx="${10 + 37 * i}" cy="${line(x)}" r="4" fill="#b2d8fa"><title>${money(x)} XLM</title></circle>`).join("")}
 <path d="M306 ${line(values[8])}L362 ${line(v)}" stroke="currentColor" stroke-dasharray="3 3"/>
 <circle cx="362" cy="${line(v)}" r="10" fill="currentColor" opacity=".14"/><circle class="request-dot" cx="362" cy="${line(v)}" r="6" fill="currentColor"/>
 <g fill="#9facbd"><text x="0" y="152">Oldest</text><text x="241" y="152">Latest</text><text x="390" y="152" text-anchor="end" fill="currentColor">Request</text></g></svg>
 <div class="range-key">25% limit · ${exact(limit)} XLM</div><div class="range-key">Paid range ${money(lo)}–${money(hi)} XLM</div><div class="measure"><span>Median <b>${money(m)} XLM</b></span><span>Request <b>${money(v)} XLM</b></span><span>Change <b>${v > m ? "+" : ""}${delta(v, m)}%</b></span></div>
 <details><summary>View all nine payments</summary><p>Paid range · ${money(lo)}–${money(hi)} XLM</p>
 <ol class="samples">${values.map((n) => "<li>" + money(n) + "</li>").join("")}</ol></details></figure>`;
}
function rules(info) {
  const { b, risk, old } = info;
  const z = (r) => score(b.amount, r);
  return `<p>The contract checks both the original and the latest nine payments. Either set can trigger a hold if the request is more than 25% above its median <strong>and</strong> the modified Z-score exceeds 3.5.</p>
 <table><thead><tr><th>History</th><th>Median (XLM)</th><th>Change</th><th>Score</th></tr></thead><tbody>
 ${[old, risk].map((r, i) => `<tr><td>${i ? "Latest" : "Original"}</td><td>${money(r.median)}</td><td>${delta(b.amount, r.median)}%</td><td>${z(r)}</td></tr>`).join("")}</tbody></table>
 <p>Score = 0.6745 × (request − median) / median absolute deviation. The current deviation is ${money(risk.mad)} XLM. A separate cap limits each payment to 0.05000 XLM. The total budget is 0.03000 XLM, three times the original median.</p>`;
}
function evidence(db, id) {
  const { pairs, b, row, paid } = db.cases[id];
  return `<div class="proofline"><div><small class="micro">Stellar Testnet · Ledger ${row.ledger}</small><h3>Check the recorded outcome</h3></div><a href="${tx + row.hash}" target="_blank" rel="noopener">View transaction ↗</a></div>
 <div class="checks"><button id="verify" class="primary">Verify on Stellar</button>
 <p role="status" id="report" data-check="archive">Archive checked locally. A live check compares this receipt with Testnet. It sends no payment.</p></div>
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
  const prior = Number(root.querySelector('[data-stage][aria-pressed="true"]')?.dataset.stage ?? 3);
  const info = db.cases[id],
    { b, risk, paid, pairs } = info;
  const choice = id + 1;
  const model = [...new Set(pairs.flatMap((group) => group.pair.map((r) => r.record.run.output)))].join(
    " / ",
  );
  const comparison =
    id === 1
      ? `<div class="compare-price"><div><span>History</span><span>25% limit</span><span>Increase</span></div>
 <div><span>Before 01</span><b>${((Number(info.old.median) * 1.25) / 1e7).toFixed(7)}</b><b>+${delta(b.amount, info.old.median)}%</b></div>
 <div><span>After 01</span><b>${((Number(risk.median) * 1.25) / 1e7).toFixed(7)}</b><b>+${delta(b.amount, risk.median)}%</b></div></div>`
      : "";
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
        ? "Both the increase and the modified Z-score exceeded their limits."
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
  root.innerHTML = `<div class="inspection ${paid ? "release" : "hold"}">
 <section class="trace" aria-label="Recorded decision path">
 <div class="rail">${["Signatures", "AI note", "Guardians", "Vault"].map((title, i) => '<button aria-pressed="' + (i === 3) + '" data-stage="' + i + '"><span>' + ("0" + (i + 1)) + "</span>" + title + "</button>").join("")}</div>
 <div class="readout"><div data-perch="start"></div><p aria-live="polite"></p><div data-perch="finish" data-priority="2"></div></div></section>
 <div class="decision"><div aria-live="polite"><div class="verdict-head"><span class="micro">Vault decision · 0${choice} / 03</span><a href="#demo/${choice}/proof" class="slip-proof">Verify ↓</a></div><h2 tabindex="-1">${paid ? "Payment released" : "Payment held"}</h2><div class="result-line">AI note · ${safe(model)} <strong>${money(paid ? b.amount : 0)} XLM transferred</strong></div></div>
 <p class="signals">${id === 1 ? "Price +" + delta(b.amount, risk.median) + "% > 25% &nbsp; <b>and</b> &nbsp; modified Z " + score(b.amount, risk) + " > 3.5" : reasons[id]}</p>
 <div class="links"><a class="btn" href="#lab/${choice}">Change the request →</a><a href="#demo/${id === 2 ? 1 : choice + 1}">${id === 2 ? "First invoice" : "Next invoice"} →</a></div>
 ${comparison}
 ${id === 2 ? wallet(db, info) : chart(info)}
 <p class="consequence">${["This payment replaced the oldest one. The median fell from 0.01000 to 0.00990 XLM.", "The request exceeded the price limit by " + exact(+b.amount - Number(risk.median) * 1.25) + " XLM. Its unusual size also triggered the second rule, a score of " + score(b.amount, risk) + " against a limit of 3.5.", "Two valid signatures confirm who approved the change. The vault still requires the wallet on file."][id]}</p>
 </div><div class="slip"><div class="slip-head"><div><small class="micro">Invoice 0${choice} · ${safe(b.supplier)}</small><div class="amount">${money(b.amount)} <small>XLM</small></div></div><button type="button" class="pip-why" aria-label="Show Pip’s explanation for this payment" aria-expanded="false" aria-controls="whyRow"><span>Why?</span></button></div>
 <div class="dest">Pay to <code>${short(b.to)}</code></div>
 <div class="audit-steps">${steps.map(([name, label, desc, flag], i) => `<details class="${flag ? "hit" : i === 1 ? "opinion" : i === 2 ? "recommend" : ""}"><summary><span>${name}</span><b>${safe(label)}</b></summary><p>${desc}</p></details>`).join("")}</div>
 <p class="scope-note">Three machines ran the same model under one administrator.</p><div class="slip-end"><span>Transferred</span><strong>${money(paid ? b.amount : 0)} XLM</strong></div><a class="slip-proof" href="#demo/${choice}/proof">Inspect the evidence ↓</a></div>
 </div>
 <div class="technical"><div data-perch="verify"></div><details id="ruleDetails"><summary>How the vault checks amounts</summary>${rules(info)}${id === 2 ? chart(info) : ""}</details>
 ${evidence(db, id)}</div>`;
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
    root
      .querySelectorAll(".trace [data-perch]")
      .forEach((el) => (el.dataset.priority = el.dataset.perch === target ? "2" : "0"));
    window.dispatchEvent(
      new CustomEvent("pip-react", {
        detail: { mood: stage < 3 ? "thinking" : paid ? "approved" : "held", target },
      }),
    );
  };
  root.querySelectorAll("[data-stage]").forEach((button, i) => (button.onclick = () => explain(i)));
  explain(action ? 3 : prior);
  const why = root.querySelector(".pip-why");
  const rowToShow = root.querySelector(".audit-steps .hit") || root.querySelector(".audit-steps .recommend");
  rowToShow.id = "whyRow";
  why.onclick = () => {
    rowToShow.open = !rowToShow.open;
    if (rowToShow.open) {
      rowToShow.querySelector("summary").focus({ preventScroll: true });
      rowToShow.scrollIntoView({ block: "nearest" });
    }
  };
  rowToShow.ontoggle = () => why.setAttribute("aria-expanded", String(rowToShow.open));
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
