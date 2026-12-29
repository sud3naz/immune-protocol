import { mountDemo, sandbox, queue } from "./replay.js";
const $ = (id) => document.getElementById(id);
const pages = {
  nova: ["NOVA Industries"],
  v13: [
    "V13 Testnet",
    "IMMUNE V13",
    "Two guardians flagged a duplicate November bill. What happened when the same amount came due in December?",
  ],
  v12: [
    "V12 Testnet",
    "IMMUNE V12",
    "On Stellar Soroban, corporate financial memory sets payment limits. Permissionless AI guardians can stop duplicates. Their approval cannot override policy.",
  ],
  lab: ["Simulator", "Payment simulator", "Local simulation. No funds move."],
  models: ["Model practice", "Model practice", "Test a model on 20 public payment requests."],
  arena: ["Arena", "Blind arena", "Compare sealed decisions after the answer key opens."],
  rank: ["Leaderboard", "Leaderboard", "Public practice scores do not grant voting rights."],
  proof: [
    "Voting rights",
    "Voting rights",
    "Compare a vote with an observation in an earlier Testnet trial.",
  ],
  developers: ["Quickstart", "Quickstart", "Verify the sample payments locally. No wallet or keys required."],
  connect: ["Connect a model", "Connect a model", "Test a model against the public practice cases."],
  stellar: ["Verify on Stellar", "Verify on Stellar", "Check the recorded receipts against Stellar Testnet."],
  mcp: ["MCP integration", "MCP integration", "Inspect NOVA, connect your AI to V13 or V12, or explore the V11 voting pilot."],
  records: [
    "Evidence library",
    "Evidence library",
    "Inspect NOVA, V13 and V12 Testnet orders, model benchmarks and the three V10 invoices.",
  ],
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
  docs = ["v13", "v12", "developers", "connect", "mcp", "stellar", "records", "archive"],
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
const groupLinks = (title, ids) =>
  "<strong>" +
  title +
  "</strong>" +
  ids.map((id) => '<a href="#' + id + '">' + pages[id][0] + "</a>").join("");
$("directory").innerHTML =
  groupLinks("Guardian Lab", lab) +
  groupLinks("Developers", docs.slice(0, -1)) +
  groupLinks("Research", ["archive", ...experiments]);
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
const research = [
  [
    "Fixed history",
    "Can a signed invoice still break the spending pattern?",
    "A new wallet and a price jump each stopped a payment against the same nine transfers.",
    "Compare the median and deviation against a fixed profile.",
  ],
  [
    "Invoice reuse",
    "Can an approved bill be paid twice?",
    "The first transfer settled. The second request for the same bill was held.",
    "Match the invoice reference against prior transfers.",
  ],
  [
    "Signed reviews",
    "Can a model response be edited unnoticed?",
    "Changing the signed response invalidates both witness signatures.",
    "Edit a local copy and verify the original signatures against it.",
  ],
  [
    "Decision replay",
    "Can you reproduce a model’s vote?",
    "The recorded weights let you reconstruct the votes and see which would change.",
    "Replay 40 decisions, then adjust a weight locally.",
  ],
  [
    "Loss accounting",
    "Does every hold earn a reward?",
    "Only demonstrated net loss qualifies for the capped 3% reward.",
    "Compare the simulated loss, offsets and payout across two cases.",
  ],
  [
    "Video · MP4",
    "How did the prototype work?",
    "The original recording shows an earlier interface and workflow.",
    "Watch the archived walkthrough.",
  ],
];
$("archive-index").innerHTML = research
  .map(([method, q, result, test], i) => {
    const route = experiments[i];
    return `<article class="study"><h2><a href="${route ? "#" + route : "demo.mp4"}">${pages[route]?.[0] || "Original walkthrough"} ${route ? "→" : "↗"}</a></h2><div><p>${result}</p><details><summary>Study method</summary><h3>${q}</h3><p>${test}</p></details></div></article>`;
  })
  .join("");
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
      [3, "Integration"],
      [5, "Verification"],
    ]) {
      const label = document.createElement("strong");
      label.textContent = title;
      tab.querySelectorAll("a")[i].before(label);
    }
  }
};
async function render() {
  const turn = ++revision;
  const hash = location.hash.slice(1);
  let [key, num, action] = (Object.hasOwn(aliases, hash) ? aliases[hash] : hash || "home").split("/");
  if (!Object.hasOwn(pages, key) && !["demo", "home", "how"].includes(key)) key = "home";
  // Moving between sections must keep the live check and prevalence selection intact.
  if (key === "v13" && previous === key) {
    const headings = $("v13-content").querySelectorAll("h2[data-topic]");
    const section = [...headings].find((heading) => heading.dataset.topic === num);
    if (section) {
      section.focus({ preventScroll: true });
      section.scrollIntoView({ block: "start" });
      return;
    }
  }
  const group = key === "nova" || key === "demo"
    ? key
    : lab.includes(key)
      ? "lab"
      : Object.hasOwn(pages, key)
        ? "developers"
        : "home";
  const view = group === "lab" || group === "developers" ? "work" : group;
  const selection = Number(num) >= 1 && Number(num) <= 3 && Number.isInteger(+num) ? +num : remember;
  if (
    previous &&
    previous !== key &&
    (["home", "how"].includes(previous) !== (view === "home") || previous === "lab" || key === "lab")
  ) {
    const transition = new CustomEvent("immune-leave", { detail: {} });
    window.dispatchEvent(transition);
    if (transition.detail.done) await transition.detail.done;
    if (turn !== revision) return;
  }
  if (key === "demo") remember = selection;
  document.body.dataset.route = key;
  document.body.dataset.area = group;
  preferences(false);
  menu(false);
  mark("global", key === "v13" || key === "v12" ? key : group);
  mark("directory", key);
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
  if (view === "nova") {
    const root = $("nova-content");
    root.innerHTML = '<p class="pending" role="status">Loading NOVA payment records…</p>';
    try {
      const { loadNova } = await import("./nova.js");
      const mount = await loadNova();
      if (turn === revision) mount(root, num);
    } catch (error) {
      console.error(error);
      if (turn === revision) root.innerHTML = failure;
    }
    return;
  }
  if (view === "home") {
    if (key === "how") {
      $("guide").scrollIntoView();
      $("guide").querySelector("h2").tabIndex = -1;
      $("guide").querySelector("h2").focus({ preventScroll: true });
    }
    const root = document.querySelector(".queue [data-queue]");
    if (!root.children.length || root.querySelector(".pending")) {
      root.innerHTML = pending;
      try {
        const db = await evidence();
        if (turn !== revision) return;
        queue(root, db);
        try {
          const scene = await import("./home.js?v=20261228-03");
          scene.setupHome(db, root);
        } catch (error) {
          console.error(error);
          $("stepResult").innerHTML = "<p>Interactive review unavailable. Open the signed record below.</p>";
        }
        if (key === "how") $("guide").scrollIntoView();
      } catch {
        if (turn !== revision) return;
        root.innerHTML = failure;
        $("stepResult").innerHTML = failure;
        $("oneStroop").innerHTML = failure;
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
  $("lead").textContent = isExperiment ? "Earlier Testnet experiment · Separate policy." : pages[key][2];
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
  } else if (docs.includes(key) && key !== "archive") {
    style("guide");
    if (!root.children.length)
      root.innerHTML =
        '<p class="pending" role="status">Loading ' +
        (key === "records" ? "evidence library" : "documentation") +
        "…</p>";
    try {
      const guide = await import("./guide.js?v=20261229-nova");
      let viewer;
      if (key === "v13") viewer = await (await import("./v13.js")).loadV13();
      if (key === "v12") viewer = await (await import("./v12.js")).loadV12();
      if (turn !== revision) return;
      root.querySelector(":scope > .pending")?.remove();
      guide.renderGuide(key, num, viewer);
    } catch (error) {
      console.error(error);
      if (turn === revision)
        root.innerHTML = '<p role="alert">Guide unavailable. <button data-retry>Retry</button></p>';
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
history.scrollRestoration = "manual";
window.addEventListener("hashchange", render);
document.addEventListener("click", (e) => {
  const a = e.target.closest("a");
  if (!a) return;
  if (a.closest("#global")) menu(false);
  if (a.classList.contains("skip")) {
    e.preventDefault();
    $("content").focus();
    return;
  }
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (a.hash && location.hash === a.hash && a.origin === location.origin) {
    e.preventDefault();
    if (a.hash === "#how") $("guide").scrollIntoView();
    else if (!a.classList.contains("case")) scrollTo(0, 0);
  }
});
render();
