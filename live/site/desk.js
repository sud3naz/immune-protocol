import { icon } from "./navigation.js";
import { mountDemo, sandbox, queue } from "./replay.js";
const $ = (id) => document.getElementById(id);
const pages = {
  lab: [
    "Try a payment",
    "Payment simulator",
    "Change a request and see which vault rules apply. No AI call, signature or transfer.",
  ],
  models: [
    "Model practice",
    "Model practice",
    "Test your decisions on public cases before entering a blind round.",
  ],
  arena: [
    "Arena",
    "Blind challenge arena",
    "Inspect past rounds and see how a model qualified for a guardian seat.",
  ],
  rank: [
    "Leaderboard",
    "Leaderboard",
    "Compare public practice scores. Ranking does not grant payment authority.",
  ],
  proof: [
    "Voting rights",
    "Voting rights",
    "Compare a guardian vote with an observation in an earlier Testnet trial.",
  ],
  developers: [
    "Quickstart",
    "Guardian SDK",
    "Inspect an invoice, connect your own model or reproduce the trial.",
  ],
  mcp: ["MCP", "Connect via MCP", "Give an AI client read-only access to the Testnet demo over local stdio."],
  records: [
    "Records",
    "Evidence library",
    "Inspect the files used by the payment replay or download the originals.",
  ],
  archive: [
    "Research archive",
    "Research archive",
    "Earlier experiments use separate contracts and policies. Their results do not describe the current vault.",
  ],
  nine: ["Payment history"],
  eight: ["Duplicate payments"],
  seven: ["Model signatures"],
  verified: ["Model replay"],
  premium: ["Rewards"],
};
const lab = ["lab", "models", "arena", "rank", "proof"],
  docs = ["developers", "mcp", "records", "archive"],
  experiments = ["nine", "eight", "seven", "verified", "premium"];
const aliases = {
  practice: "verified",
  learn: "how",
  resources: "developers",
  invoices: "demo",
  machines: "demo/2/proof",
  desk: "demo",
  ten: "home",
  overview: "home",
  payments: "demo",
  receipt: "demo",
  policy: "demo/2/rules",
  leaderboard: "rank",
  sdk: "developers",
  docs: "developers",
  content: "home",
};
const files = [
  ["bills10.json", "Invoices", "Three synthetic requests from DEMO-LABS."],
  ["history10.json", "Starting payments", "Nine payment operations in a single Testnet transaction."],
  ["plan10.json", "Payment policy", "Approved wallet, initial amounts and operator identifiers."],
  [
    "ten-records.json",
    "Witness reports",
    "Six signed statements for each invoice, grouped by guardian seat.",
  ],
  ["ten.json", "Vault manifest", "Contract address, code hash and public keys."],
  [
    "archive10.json",
    "Settlement evidence",
    "Invoice approvals, signed envelopes and transaction metadata in XDR.",
  ],
  ["audit10.json", "Audit export", "Derived decisions, votes and ledger references."],
  ["journal.txt", "Accounting journal", "Synthetic supplier invoices in Beancount format."],
];
const filesBox = $("records-content");
function directory() {
  filesBox.innerHTML = files
    .map(
      ([file, title, desc], i) =>
        "<details><summary>" +
        title +
        "</summary><p>" +
        desc +
        '</p><a href="' +
        file +
        '" download>Download ' +
        file +
        ' ↓</a><pre tabindex="0" aria-label="' +
        title +
        '"></pre></details>',
    )
    .join("");
  filesBox.querySelectorAll("details").forEach(
    (el, i) =>
      (el.ontoggle = async () => {
        const pre = el.querySelector("pre");
        if (!el.open || pre.dataset.loaded) return;
        pre.textContent = "Reading file…";
        try {
          const res = await fetch(files[i][0]);
          if (!res.ok) throw Error();
          pre.textContent = await res.text();
          pre.dataset.loaded = "true";
        } catch {
          pre.textContent = "Could not read the file. Close and reopen to retry.";
        }
      }),
  );
}
directory();
$("archive-index").innerHTML =
  experiments
    .map(
      (route, i) =>
        '<a class="experiment" href="#' +
        route +
        '"><span class="micro">0' +
        (i + 1) +
        "</span><strong>" +
        pages[route][0] +
        "</strong><span>" +
        [
          "Compare a request with a fixed spending history.",
          "Check why a second payment for one invoice failed.",
          "Inspect signed model responses and test a modified copy.",
          "Recalculate 40 decisions and change a model weight.",
          "Trace the 3% reward calculation in two controlled cases.",
        ][i] +
        "</span><span>→</span></a>",
    )
    .join("") +
  '<a class="experiment" href="demo.mp4"><span class="micro">MP4</span><strong>Original walkthrough</strong><span>Recorded with a previous interface.</span><span>↗</span></a>';
const menu = (open) => {
  $("menu").setAttribute("aria-expanded", String(open));
  $("global").classList.toggle("open", open);
};
$("menu").onclick = () => menu(!$("global").classList.contains("open"));
document.addEventListener("click", (e) => {
  if (!e.target.closest("#menu")) menu(false);
});
document.addEventListener("focusin", (e) => {
  if (!e.target.closest("#menu,#global")) menu(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && $("global").classList.contains("open")) {
    menu(false);
    $("menu").focus();
  }
});
const mark = (nav, hash) =>
  $(nav)
    .querySelectorAll("a")
    .forEach((el) =>
      el.hash === "#" + hash ? el.setAttribute("aria-current", "page") : el.removeAttribute("aria-current"),
    );
let data,
  revision = 0,
  previous,
  remember = 2;
const evidence = () =>
  (data ??= import("./ten-app.js").catch((e) => {
    data = null;
    throw e;
  }));
const initialized = new Set();
function style(name) {
  if (initialized.has(name)) return;
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = name + ".css";
  document.head.append(css);
  initialized.add(name);
}
const pending = '<p class="pending" role="status">Checking the signed records on this device…</p>';
const failure =
  '<p role="alert" class="pending">The records could not be checked. No decision is available. <button data-retry>Retry</button></p>';
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-retry]")) location.reload();
});
const tabs = (group, key) => {
  const tab = $("tabs");
  const names = group
    .map((id) => '<a href="#' + id + '">' + icon(id) + (pages[id]?.[0] || "Index") + "</a>")
    .join("");
  if (tab.dataset.names !== names) {
    tab.innerHTML = names;
    tab.dataset.names = names;
  }
  mark("tabs", key);
  const select = $("mobileTabs");
  select.innerHTML = group
    .map(
      (id) =>
        '<option value="' +
        id +
        '">' +
        (lab.includes(id) ? "Lab" : experiments.includes(id) ? "Archive" : "Docs") +
        "  /  " +
        pages[id][0] +
        "</option>",
    )
    .join("");
  select.value = key;
  select.onchange = () => (location.hash = select.value);
};
async function render() {
  const turn = ++revision;
  const hash = location.hash.slice(1);
  let [key, num, action] = (aliases[hash] || hash || "home").split("/");
  if (!Object.hasOwn(pages, key) && !["demo", "home", "how"].includes(key)) key = "home";
  const group = lab.includes(key)
    ? "lab"
    : Object.hasOwn(pages, key)
      ? "developers"
      : key === "demo"
        ? "demo"
        : "home";
  const view = group === "lab" || group === "developers" ? "work" : group;
  const selection = Number(num) >= 1 && Number(num) <= 3 && Number.isInteger(+num) ? +num : remember;
  if (key === "demo") remember = selection;
  document.body.dataset.route = key;
  menu(false);
  mark("global", group);
  document.querySelectorAll("[data-view]").forEach((el) => (el.hidden = el.dataset.view !== view));
  document.title =
    (key === "demo" ? "Payment replay" : pages[key]?.[0] || "Payment checks on Stellar") + " · IMMUNE";
  const stay = key === "demo" && previous === "demo";
  if (!stay) {
    window.scrollTo(0, 0);
    if (previous) $("content").focus({ preventScroll: true });
  }
  previous = key;
  if (view !== "work") window.dispatchEvent(new CustomEvent("immune-route", { detail: key }));
  if (view === "home") {
    if (key === "how") {
      $("guide").scrollIntoView();
      $("guide").querySelector("a").focus({ preventScroll: true });
    }
    const root = document.querySelector(".queue [data-queue]");
    if (!root.children.length || root.querySelector(".pending")) {
      root.innerHTML = pending;
      try {
        queue(root, await evidence());
      } catch {
        root.innerHTML = failure;
      }
    }
    return;
  }
  if (view === "demo") {
    const root = $("receiptView");
    const cases = document.querySelector("[data-view=demo] [data-queue]");
    if (!root.children.length) root.innerHTML = pending;
    try {
      const db = await evidence();
      if (turn !== revision) return;
      queue(cases, db, selection);
      const filter = $("outcomes");
      if (!filter.children.length) {
        const count = db.cases.filter((x) => x.paid).length;
        filter.innerHTML =
          '<option value="all">All (' +
          db.cases.length +
          ')</option><option value="paid">Released (' +
          count +
          ')</option><option value="held">Held (' +
          (db.cases.length - count) +
          ")</option>";
        filter.hidden = false;
      }
      const links = [...cases.children];
      const show = (i) => filter.value === "all" || filter.value === (db.cases[i].paid ? "paid" : "held");
      if (!stay || !show(selection - 1)) filter.value = "all";
      const apply = () => links.forEach((link, i) => (link.hidden = !show(i)));
      filter.onchange = () => {
        apply();
        if (!show(selection - 1)) location.hash = links.find((a) => !a.hidden).hash;
      };
      apply();
      mountDemo(root, db, selection - 1, action);
      if (stay && !action && cases.getBoundingClientRect().top < 0) {
        cases.scrollIntoView();
        links[selection - 1].focus({ preventScroll: true });
      }
    } catch {
      if (turn === revision) root.innerHTML = failure;
    }
    return;
  }
  const isExperiment = experiments.includes(key),
    part = isExperiment ? "archive-content" : key === "archive" ? "archive-index" : key + "-content";
  document
    .querySelectorAll("[data-view=work]>div:not(.workhead)")
    .forEach((el) => (el.hidden = el.id !== part));
  const root = $(part);
  tabs(group === "lab" ? lab : isExperiment ? ["archive", ...experiments] : docs, key);
  $("workTitle").textContent = isExperiment ? pages[key][0] : pages[key][1];
  $("lead").textContent = isExperiment
    ? "Earlier Testnet experiment · Separate from the current payment replay."
    : pages[key][2];
  window.dispatchEvent(new CustomEvent("immune-route", { detail: key }));
  $("group").textContent =
    group === "lab" ? "Guardian Lab" : isExperiment ? "Research archive" : "Developers";

  if (key === "lab") {
    if (!num && root.querySelector("#quantity")) return;
    if (!root.children.length) root.innerHTML = pending;
    try {
      const db = await evidence();
      if (turn === revision) sandbox(root, db, selection - 1);
    } catch {
      root.innerHTML = failure;
    }
  } else if (isExperiment || group === "lab") {
    style(isExperiment ? "archive" : "lab");
    if (!root.children.length) root.innerHTML = '<p role="status" class="pending">Opening the workspace…</p>';
    try {
      await (isExperiment ? import("./archive-app.js") : import("./lab-app.js"));
      root.querySelector(":scope > .pending")?.remove();
    } catch {
      if (turn === revision)
        root.innerHTML =
          '<p role="alert" class="pending">The workspace did not load. <button data-retry>Retry</button></p>';
    }
  }
}
document.querySelectorAll(".docgrid pre").forEach((pre) => {
  const bar = document.createElement("div"),
    button = document.createElement("button");
  bar.className = "codebar";
  bar.textContent = pre.textContent.trim().startsWith("{") ? "JSON" : "Terminal";
  button.textContent = "Copy";
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(pre.textContent);
      button.textContent = "Copied";
    } catch {
      const range = document.createRange();
      range.selectNodeContents(pre);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      button.textContent = "Selected";
    }
    setTimeout(() => (button.textContent = "Copy"), 1800);
  };
  bar.append(button);
  pre.before(bar);
});
window.addEventListener("hashchange", render);
document.addEventListener("click", (e) => {
  const a = e.target.closest("a");
  if (!a) return;
  if (a.classList.contains("skip")) {
    e.preventDefault();
    $("content").focus();
    return;
  }
  if (a.hash && location.hash === a.hash && a.origin === location.origin) {
    e.preventDefault();
    if (a.hash === "#how") $("guide").scrollIntoView();
    else if (a.classList.contains("slip-proof")) {
      $("proofDetails").open = true;
      document.querySelector(".proofline").scrollIntoView();
      $("verify").focus({ preventScroll: true });
    } else if (!a.classList.contains("case")) scrollTo(0, 0);
  }
});
render();
