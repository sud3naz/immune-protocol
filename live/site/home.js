// All amounts on this page are computed in stroops from the checked archive.
const id = (key) => document.getElementById(key);
const xlm = (value, places = 5) => {
  const n = BigInt(value);
  return (
    String(n / 10000000n) +
    "." +
    String(n % 10000000n)
      .padStart(7, "0")
      .slice(0, places)
  );
};
const react = (mood) =>
  window.dispatchEvent(new CustomEvent("pip-react", { detail: { mood, target: "vault" } }));
function readings(c) {
  const results = new Set(c.pairs.flatMap(({ pair }) => pair.map(({ record }) => record.run.output)));
  return results.size === 1 && results.has("ALLOW") ? "Allow" : "Check reports";
}
function inspect(db, root) {
  const slip = id("invoiceSlip");
  const links = [...root.querySelectorAll(".case")];
  function show(i, first = false) {
    const c = db.cases[i],
      held = !c.paid;
    const priceLimit = (c.risk.median * 5n) / 4n;
    const priceLine = c.risk.high ? '<div class="paperLimit">Limit ' + xlm(priceLimit, 7) + " XLM</div>" : "";
    const reason = c.risk.changed
      ? "Unlisted wallet"
      : c.risk.high
        ? BigInt(c.b.amount) - priceLimit + " stroops over"
        : "Within policy";
    slip.dataset.result = held ? "held" : "paid";
    slip.innerHTML =
      '<a href="#demo/' +
      (i + 1) +
      '"><div class="serial"><b>Invoice 0' +
      (i + 1) +
      '</b><span>Stellar</span></div><div class="sum">' +
      xlm(c.b.amount) +
      " <small>XLM</small>" +
      priceLine +
      '</div><div class="stamp">AI note <strong>' +
      readings(c) +
      '</strong></div><div class="stamp">Vault <strong>' +
      (held ? "Held" : "Paid") +
      '</strong></div><div class="why">' +
      reason +
      '</div><svg viewBox="0 0 184 21" aria-hidden="true">' +
      Array.from(
        c.row.hash,
        (v, k) =>
          '<rect x="' + k * 2.88 + '" width="' + [0.8, 1.6, 2.2][parseInt(v, 16) % 3] + '" height="21"/>',
      ).join("") +
      "</svg></a>";
    slip.removeAttribute("aria-busy");
    links.forEach((link, k) => link.classList.toggle("selected", i === k));
    if (!first) react(held ? "held" : "approved");
  }
  links.forEach((link, i) => {
    link.onpointerenter = (e) => {
      if (e.pointerType === "mouse") show(i);
    };
    link.onfocus = () => show(i);
  });
  root.onpointerleave = () => show(1, true);
  root.onfocusout = (e) => {
    if (!root.contains(e.relatedTarget)) show(1, true);
  };
  show(1, true);
}
function stages(c) {
  const steps = id("steps"),
    result = id("stepResult");
  const stages = [
    [
      "Invoice approval",
      "Two signatures match",
      "Accounting approved the request for " +
        xlm(c.b.amount) +
        " XLM. Both signatures match the invoice, including its amount and recipient.",
      '<span class="signed">✓ &nbsp;ERP signature</span><span class="signed">✓ &nbsp;Treasury signature</span>',
    ],
    [
      "AI review",
      "The note passed",
      "Qwen read only the invoice note. The model had no payment history or wallet address to compare.",
      "<q>Invoice approved and unpaid.</q><b>" + readings(c) + "</b>",
    ],
    [
      "Guardian checks",
      "The limit moved",
      "Invoice 01 lowered the median of the last nine payments. This request exceeded the updated 25% threshold and the modified Z-score cutoff.",
      "<span>Median, XLM</span><strong>" + xlm(c.old.median) + " → " + xlm(c.risk.median) + "</strong>",
    ],
    [
      "Vault decision",
      c.paid ? "Paid" : "Transfer held",
      "Three guardian seats submitted votes. Their reports came from three machines running the same model under one administrator.",
      "<span>Transferred</span><strong>" + xlm(c.paid ? c.b.amount : 0n) + " XLM</strong>",
    ],
  ];
  steps.innerHTML = stages
    .map(
      ([label], i) =>
        '<button type="button" aria-controls="stepResult"><span>0' +
        (i + 1) +
        "</span>" +
        label +
        "</button>",
    )
    .join("");
  const select = (i) => {
    Array.from(steps.children).forEach((b, j) => b.setAttribute("aria-pressed", j === i));
    const [, title, body, proof] = stages[i];
    result.innerHTML =
      '<div><div class="illustration">' + proof + "</div><h3>" + title + "</h3><p>" + body + "</p></div>";
  };
  Array.from(steps.children).forEach((b, i) => (b.onclick = () => select(i)));
  select(0);
}
function experiment(db) {
  const c = db.cases[1],
    cutoff = (c.risk.median * 5n) / 4n;
  const box = id("oneStroop");
  box.innerHTML =
    '<div class="tryHead">Local simulation</div><div class="tryChoice" role="group" aria-label="Choose a simulated amount in XLM">' +
    [cutoff, cutoff + 1n].map((n) => "<button>" + xlm(n, 7) + " <small>XLM</small></button>").join("") +
    '</div><div role="status" id="microDecision"></div>';
  const buttons = [...box.querySelectorAll("button")];
  function select(i) {
    const r = db.rolling(db.anchor, c.samples, c.b.to, cutoff + BigInt(i), c.risk.spent);
    const held = r.high || r.budget || r.changed;
    buttons.forEach((b, j) => b.setAttribute("aria-pressed", i === j));
    id("microDecision").innerHTML =
      '<strong class="' +
      (held ? "over" : "within") +
      '">' +
      (held ? "Would hold" : "Would pay") +
      "</strong> " +
      (i ? "One stroop above the limit." : "Exactly at the 25% limit.");
  }
  buttons.forEach((b, i) => (b.onclick = () => select(i)));
  select(0);
}
export function setupHome(db, root) {
  inspect(db, root);
  stages(db.cases[1]);
  experiment(db);
}
