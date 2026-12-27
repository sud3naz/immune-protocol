import { mountDemo, sandbox, queue } from "./replay.js";
const $ = (id) => document.getElementById(id);
const pages = {
  lab: ["Simulator", "Payment simulator", "Local simulation. No AI call, signature or transfer."],
  models: ["Model practice", "Model practice", "Score 20 public cases before entering a blind round."],
  arena: ["Arena", "Blind challenge arena", "Compare recorded results on Stellar Testnet."],
  rank: ["Leaderboard", "Leaderboard", "Public practice scores do not grant voting rights."],
  proof: [
    "Voting rights",
    "Voting rights",
    "Compare a vote with an observation in an earlier Testnet trial.",
  ],
  developers: ["Quickstart", "Quickstart", "Verify the sample payments locally. No wallet or keys required."],
  connect: ["Connect a model", "Connect a model", "Test a model against the public practice cases."],
  stellar: ["Verify on Stellar", "Verify on Stellar", "Check the recorded receipts against Stellar Testnet."],
  mcp: ["MCP integration", "MCP integration", "Give your AI client read-only access over local stdio."],
  records: ["Evidence library", "Evidence library", "Inspect or download the original Testnet records."],
  archive: [
    "Research archive",
    "Research archive",
    "These earlier experiments used separate contracts and policies.",
  ],
  nine: ["Payment history"],
  eight: ["Duplicate payments"],
  seven: ["Model signatures"],
  verified: ["Model replay"],
  premium: ["Rewards"],
};
const lab = ["lab", "models", "arena", "rank", "proof"],
  docs = ["developers", "connect", "mcp", "stellar", "records", "archive"],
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
  [
    "bills10.json",
    "Invoices",
    "Synthetic invoices V10-001, V10-002 and V10-003. Amounts are in stroops. V10-002 requests 124500 stroops (0.01245 XLM).",
  ],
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
const search = document.createElement("input");
search.type = "search";
search.placeholder = "Find an invoice ID, name or file type";
search.setAttribute("aria-label", "Find evidence");
const empty = document.createElement("p");
empty.textContent = "No matching files.";
empty.hidden = true;
filesBox.prepend(search, empty);
const rows = [...filesBox.querySelectorAll("details")];
rows.forEach((el, i) => {
  const meta = document.createElement("small");
  meta.textContent = files[i][0];
  el.querySelector("summary").append(meta);
  if (i === 0)
    el.querySelector("p").insertAdjacentHTML(
      "beforeend",
      ' <a href="#demo/2/rules">Check the rule</a> · <a href="#demo/2/proof">Verify receipt</a>',
    );
});
search.oninput = () => {
  rows.forEach(
    (el, i) => (el.hidden = !files[i].join(" ").toLowerCase().includes(search.value.trim().toLowerCase())),
  );
  empty.hidden = rows.some((el) => !el.hidden);
};
function preferences(open) {
  $("prefs").setAttribute("aria-expanded", String(open));
  $("prefBox").hidden = !open;
}
$("prefs").onclick = () => preferences($("prefBox").hidden);
for (const name of ["click", "focusin"])
  document.addEventListener(name, (e) => {
    if (!e.target.closest(".behavior")) preferences(false);
  });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("prefBox").hidden) {
    preferences(false);
    $("prefs").focus();
  }
});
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
  const names = group.map((id) => '<a href="#' + id + '">' + (pages[id]?.[0] || "Index") + "</a>").join("");
  tab.innerHTML = names;
  mark("tabs", key);
  if (group === docs) {
    for (const [i, title] of [
      [0, "Guardian SDK"],
      [1, "Integration"],
      [3, "Verification"],
    ]) {
      const label = document.createElement("strong");
      label.textContent = title;
      tab.querySelectorAll("a")[i].before(label);
    }
  }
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
  document.body.dataset.area = group;
  preferences(false);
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
      const links = [...cases.children];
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
document.querySelectorAll("[data-lang]").forEach(
  (tab) =>
    (tab.onclick = () => {
      for (const el of document.querySelectorAll("[data-lang]")) {
        el.setAttribute("aria-pressed", String(el === tab));
        $(el.dataset.lang).hidden = el !== tab;
      }
    }),
);
document.querySelectorAll(".article pre").forEach((pre) => {
  const code = pre.textContent.trim();
  const box = document.createElement("div"),
    button = document.createElement("button"),
    notice = document.createElement("span");
  box.className = "snippet";
  button.setAttribute("aria-label", "Copy code");
  button.innerHTML =
    '<svg width="16" height="16" viewBox="0 0 20 20" stroke="currentColor" fill="none" stroke-width="1.5" aria-hidden="true"><rect x="7" y="7" width="10" height="11" rx="2"/><path d="M4 13H2V2h10v2"/></svg>';
  notice.setAttribute("role", "status");
  pre.before(box);
  box.append(pre, button, notice);
  pre.tabIndex = 0;
  pre.replaceChildren();
  for (const part of code.split(/("[^"]*"|^npm|^node|^python3|--[a-z-]+|MODEL_NAME|\b\d+\b)/gm)) {
    if (!part) continue;
    if (/^("|npm$|node$|python3$|--|MODEL_NAME$|\d+$)/.test(part)) {
      const token = document.createElement(part.startsWith('"') || part.startsWith("-") ? "i" : "b");
      token.textContent = part;
      pre.append(token);
    } else pre.append(part);
  }
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(code);
      notice.textContent = "Copied";
    } catch {
      const r = document.createRange();
      r.selectNodeContents(pre);
      getSelection().removeAllRanges();
      getSelection().addRange(r);
      notice.textContent = "Selected";
    }
    setTimeout(() => (notice.textContent = ""), 1550);
  };
});
history.scrollRestoration = "manual";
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
    else if (!a.classList.contains("case")) scrollTo(0, 0);
  }
});
render();
