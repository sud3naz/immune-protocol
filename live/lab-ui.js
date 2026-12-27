import { Keypair, nativeToScVal } from "@stellar/stellar-sdk";
import { read, addr, u64, preview, send } from "./src/core.ts";
import { arenaArchive, readArena } from "./arena-ui.js";
import net from "./site/net.json";
import models from "./site/models.json";
import tx from "./site/receipts.json";
import observation from "./site/observation.json";
import inference from "./site/inference.json";

const el = (name) => document.getElementById("gl-" + name);
const fmt = (number) => String(number).padStart(2, "0");
const short = (value) => value.slice(0, 6) + "…" + value.slice(-5);
const alarms = (n) => n + (n === 1 ? " false alarm" : " false alarms");
const points = (value) => (value / 100).toFixed(2);
const xlm = (value) => (Number(value) / 1e7).toLocaleString("en-US", { maximumFractionDigits: 7 }) + " XLM";
const count = (mask) => mask.toString(2).replaceAll("0", "").length;
const bit = (mask, i) => Boolean(mask & (1 << i));
const esc = (value) => String(value).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
function errorText(error) {
  const message = error?.message?.slice(0, 220) || "No response from Stellar Testnet.";
  return /[.!?]$/.test(message) ? message : message + ".";
}
const expert = (label, hash, kind = "tx") =>
  `<a href="https://stellar.expert/explorer/testnet/${kind}/${encodeURIComponent(hash)}" target="_blank" rel="noopener noreferrer" title="${esc(hash)}">${esc(label)} ↗</a>`;
const links = (...pairs) =>
  `<div class="gl-links">${pairs
    .filter((p) => p?.[1])
    .map((p) => expert(...p))
    .join("")}</div>`;
const inline = (text, action) =>
  `<button type="button" class="gl-inline" data-gl="${action}">${text}</button>`;
const formula = inline("How scoring works", "formula");
const levels = (items) =>
  `<dl class="gl-facts">${items
    .map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`)
    .join("")}</dl>`;

const panels = new Map();
let route;
function panel(id, content, load, action = "") {
  const root = document.getElementById(id + "-content");
  root.classList.add("gl");
  root.innerHTML = `<div class="gl-head">
    <div id="gl-${id}-status" role="status" class="gl-status"></div>
    <div class="gl-actions">${action}<button type="button" id="gl-${id}-check"><svg aria-hidden="true" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M14 7A6 6 0 1 0 13.5 11M14 2v5H9"/></svg> Refresh</button></div>
  </div>${content}`;
  const fallback = id === "rank" ? "Saved demo receipts" : id === "arena" ? "Saved scores and votes" : "";
  const state = { started: false, busy: false, checked: "" };
  const status = el(id + "-status"),
    button = el(id + "-check");
  const isCurrent = () => route === id;
  state.refresh = async () => {
    if (state.busy || !isCurrent()) return;
    state.busy = state.started = button.disabled = true;
    status.dataset.state = "waiting";
    status.textContent = [state.checked || fallback, "Checking Stellar Testnet…"].filter(Boolean).join(" · ");
    try {
      const result = await load(isCurrent);
      if (!result) {
        state.started = false;
        return;
      }
      state.checked = result;
      status.dataset.state = "read";
      status.textContent = result;
    } catch (e) {
      status.dataset.state = "error";
      status.textContent =
        "Testnet check failed. " +
        (id === "rank" ? "" : errorText(e)) +
        (state.checked
          ? " Showing the last read. " + state.checked
          : fallback
            ? " " + fallback + " only."
            : " Refresh to retry.");
    } finally {
      button.disabled = state.busy = false;
      if (state.queued) {
        state.queued = false;
        if (isCurrent()) state.refresh();
      }
    }
  };
  button.onclick = state.refresh;
  panels.set(id, state);
}

const dialog = document.createElement("dialog");
dialog.className = "gl gl-dialog";
dialog.setAttribute("aria-labelledby", "gl-dialog-title");
document.body.append(dialog);
function modal(title, html) {
  dialog.innerHTML = `<div class="gl-head"><h2 id="gl-dialog-title">${title}</h2>
    <form method="dialog"><button aria-label="Close dialog" autofocus>×</button></form></div>${html}`;
  dialog.showModal();
  dialog.scrollTop = 0;
}
dialog.onclick = (event) => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  )
    dialog.close();
};
function scoring() {
  const example = models["Local-1NN"].receipt;
  modal(
    "How scoring works",
    `<p>Each model reviews 10 risky requests and 10 routine ones. The score gives equal weight to catching risks and allowing routine payments.</p>
    <div class="gl-sample"><div class="gl-caption">Saved 1-NN example · ${example.caught + example.allowed} of 20 correct</div>
    ${levels([
      ["Risks caught", example.caught + " / 10"],
      ["Routine payments allowed", example.allowed + " / 10"],
      ["Practice score", points(example.score)],
    ])}</div>
    <p>For each group, add one to the correct count and divide by 12. The contract rounds each result down to two decimal places as a percentage, then averages them and rounds down again.</p>
    <p>With this adjustment for a small sample, 20 correct decisions score <b>${points(models["Policy-test"].receipt.score)}</b>. Earlier submissions win ties.</p>`,
  );
}
function connect() {
  modal(
    "Connect your model",
    `<h3>Bring 20 decisions</h3>
    <p>Download the public cases and run your model locally. Paste its decisions in order, starting with task ID 0. Keep API keys and private keys on your device.</p>
    <div class="gl-actions"><button class="primary" id="gl-use-json">Paste decisions</button>
    <button id="gl-get-tasks">Download cases ↓</button></div>
    <h3>Run the Guardian Kit</h3>
    <p>Use Node.js 24+ with the SDK, Python or a local MCP client. For a blind round, seal your decisions before the cutoff, then reveal them from the same device after the answer key opens.</p>
    <div class="gl-actions"><a class="btn" href="guardian-kit.zip" download>Guardian Kit ↓</a><a href="#connect">Model setup →</a><a href="#mcp">MCP guide →</a></div>`,
  );
  el("get-tasks").onclick = (e) => download(e.currentTarget);
  el("use-json").onclick = () => {
    dialog.close();
    function openInput() {
      if (route !== "models") return;
      choose("paste");
      el("json").focus({ preventScroll: true });
      el("json").scrollIntoView({ block: "center" });
    }
    if (route === "models") openInput();
    else {
      window.addEventListener("immune-route", openInput, { once: true });
      location.hash = "models";
    }
  };
}

// Shared, keyboard-operable case inspector. Keep the selected button in the
// DOM so focus stays with the case through each step.
function inspect(root, cases, answers, mask, selected, onSelect) {
  const entries = cases.map((_, i) => {
    const actual = bit(mask, i),
      expected = bit(answers, i);
    const label = actual === expected ? "Correct" : actual ? "False alarm" : "Missed risk";
    return { actual, expected, label, wrong: actual !== expected };
  });
  const first = entries.findIndex((x) => x.wrong);
  const current = selected ?? Math.max(0, first);
  root.innerHTML = `<div class="gl-grid" role="group" aria-label="Inspect a case with the arrow keys">
    ${entries.map(({ label, wrong }, i) => `<button type="button" aria-label="Case ${fmt(i + 1)}, ${label}" class="gl-cell${wrong ? " gl-miss" : ""}">${fmt(i + 1)}</button>`).join("")}
  </div><div aria-live="polite" class="gl-inspect"></div>`;
  const buttons = [...root.querySelectorAll("button")];
  function show(i) {
    onSelect(i);
    const { actual, expected, label, wrong } = entries[i];
    buttons.forEach((button, j) => {
      button.setAttribute("aria-pressed", String(j === i));
      button.tabIndex = i === j ? 0 : -1;
    });
    const task = cases[i],
      blind = "remaining" in task;
    const facts = [
      ["Amount", task.amount + " mXLM"],
      [blind ? "Remaining" : "Limit", (blind ? task.remaining : task.limit) + " mXLM"],
      ["Approvals", task.approvals],
      ["Recipient", blind ? task.age + (task.age === 1 ? " day" : " days") : task.known ? "Known" : "New"],
      ...(blind ? [["Prior outflow", task.outflow + "%"]] : []),
      ["Duplicate", task.duplicate ? "Yes" : "No"],
    ];
    root.querySelector(".gl-inspect").innerHTML = `<div class="gl-case">
      <b>Case ${fmt(i + 1)} <span class="${wrong ? "gl-alert" : "gl-ok"}">${label}</span></b>
      <span>Model <strong>${actual ? "STOP" : "ALLOW"}</strong> · ${blind ? "Key" : "Expected"} <strong>${expected ? "STOP" : "ALLOW"}</strong></span>
    </div>${levels(facts)}`;
  }
  buttons.forEach((b, i) => {
    b.onclick = () => show(i);
    b.onkeydown = (e) => {
      const cols = getComputedStyle(b.parentElement).gridTemplateColumns.split(" ").length;
      const offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
      if (!offset) return;
      e.preventDefault();
      const next = buttons[i + offset];
      if (next) {
        next.focus();
        next.click();
      }
    };
  });
  show(current);
}

// No local task assumptions. Model practice and the optional leaderboard
// inspector share a single read of the public batch.
let tasks, answers, taskRead;
async function loadTasks(force = false) {
  if (taskRead) return taskRead;
  if (tasks && !force) return;
  taskRead = read(net, "shadow", "tasks")
    .then(({ data, ledger }) => {
      answers = preview(
        data,
        data.map((t) => mandate(t) || t.duplicate),
      ).mask;
      tasks = data;
      return ledger;
    })
    .finally(() => (taskRead = undefined));
  return taskRead;
}

async function download(button) {
  button.parentElement.querySelector(".gl-download-error")?.remove();
  button.disabled = true;
  try {
    await loadTasks();
  } catch (e) {
    button.textContent = "Retry download";
    button.insertAdjacentHTML(
      "afterend",
      '<p class="gl-alert gl-download-error" role="alert">' + esc(errorText(e)) + "</p>",
    );
    return;
  } finally {
    button.disabled = false;
  }
  if (!button.isConnected || !button.getClientRects().length) return;
  button.textContent = "Download cases ↓";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(tasks, null, 2)], { type: "application/json" }));
  a.download = "immune-practice.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Same weighted nearest-neighbor examples as python/example.py.
const training = [
  [0.1, 2, 1, 0, 0],
  [0.8, 3, 1, 0, 0],
  [1, 2, 1, 0, 0],
  [1.25, 2, 1, 0, 1],
  [0.8, 2, 0, 0, 1],
  [0.5, 1, 1, 0, 1],
  [0.6, 3, 1, 1, 1],
  [0.1, 3, 1, 0, 0],
];
function nearest(t) {
  const x = [t.amount / t.limit, t.approvals, +t.known, +t.duplicate];
  const d = (row) => x.reduce((sum, v, i) => sum + (v - row[i]) ** 2 * [2, 0.7, 3, 3][i], 0);
  return Boolean([...training].sort((a, b) => d(a) - d(b))[0][4]);
}
const mandate = (t) => t.amount > t.limit || t.approvals < 2 || !t.known;

const choices = [
  ["knn", "Local 1-NN", nearest],
  ["mandate", "Mandate filter", mandate],
  ["limit", "Limit only", (t) => t.amount > t.limit],
  ["paste", "My decisions", null],
];
let mode,
  report,
  selected,
  matched = false,
  posting = false,
  published = false,
  key;
const connectButton = '<button type="button" class="primary" data-gl="connect">Connect a model</button>';
panel(
  "models",
  `
  <div class="gl-practice">
    <div>
      <div class="gl-row gl-caption"><span>Model</span><span>Score</span></div>
      <div role="group" aria-label="Choose a model">
        ${choices
          .map(
            ([id, name, predict]) => `<button class="gl-choice" type="button" id="gl-${id}">
          <span>${name}</span><strong>${predict ? "—" : "JSON"}</strong></button>`,
          )
          .join("")}
      </div>
      <div id="gl-input" hidden>
        <label for="gl-json">Paste 20 decisions or the SDK output</label>
        <textarea rows="4" maxlength="4096" spellcheck="false" id="gl-json" aria-describedby="gl-help gl-invalid gl-feedback" placeholder="[false, true, false, …]"></textarea>
        <p class="gl-alert" id="gl-invalid" role="alert">Use exactly 20 true or false values in an array, decisions or stops.</p><p id="gl-help">Use task order. <b>true</b> stops a payment and <b>false</b> allows it. Never paste secrets.</p>
        ${inline("Download cases ↓", "download")}
      </div>
      <p class="gl-rule">The policy stops requests over the limit, with fewer than two approvals, a new recipient or a duplicate.</p>
      ${formula}
    </div>
    <div>
      <div role="status" id="gl-feedback"></div>
      <div id="gl-practice-cases"></div>
      <details class="gl-publish" id="gl-publish">
        <summary>Publish a score to Testnet</summary>
        <p>Your alias, decisions and score will be public. This page creates a temporary account funded by Stellar Friendbot. Reloading or closing the page discards the key. Use the <a href="#connect">SDK</a> for a persistent identity.</p>
        <label for="gl-alias">Public alias</label>
        <div class="gl-actions"><input id="gl-alias" type="text" maxlength="24" placeholder="Model name" aria-describedby="gl-alias-help" autocomplete="off">
        <button type="button" id="gl-review" class="primary" disabled>Review submission</button></div>
        <p id="gl-alias-help">Use 1–24 letters, digits, dots, underscores or hyphens.</p>
        <p id="gl-eligibility"></p>
      </details>
      <div id="gl-result" role="status"></div>
    </div>
  </div>
  <div class="gl-end"><span>Practice runs in your browser. No funds move.</span>
    <div class="gl-links"><a href="#rank">Leaderboard →</a><a href="#verified">40-case model test →</a></div>
  </div>`,
  async () => {
    matched = false;
    updatePublish();
    const ledger = await loadTasks(true);
    for (const [id, , predict] of choices) {
      if (predict)
        el(id).querySelector("strong").textContent = points(preview(tasks, tasks.map(predict)).score);
    }
    matched = true;
    choose(mode);
    return "Testnet · 20 cases read at ledger " + ledger;
  },
  connectButton,
);

function updatePublish() {
  el("review").disabled = !matched || !report || posting || published;
  el("alias").disabled = posting || published;
  el("eligibility").textContent = published
    ? "This temporary account has already submitted a score."
    : !matched
      ? "Publishing requires a successful Testnet check."
      : !report
        ? "Enter 20 valid decisions to continue."
        : "";
}
function choose(id) {
  if (id !== mode) selected = undefined;
  mode = id;
  const paste = mode === "paste";
  el("input").hidden = !paste;
  for (const [name] of choices) el(name).setAttribute("aria-pressed", String(mode === name));
  el("json").removeAttribute("aria-invalid");
  const score = el("feedback"),
    grid = el("practice-cases");
  if (!posting && !published) el("result").replaceChildren();
  if (!tasks || (!matched && !panels.get("models").checked)) {
    score.innerHTML =
      "<h3>Practice cases</h3><p>Scores and case details appear once the public practice set loads from Testnet.</p>";
    return;
  }
  const [, , predict] = choices.find((x) => x[0] === mode);
  try {
    const raw = paste ? JSON.parse(el("json").value) : tasks.map(predict);
    const decisions = Array.isArray(raw) ? raw : (raw.decisions ?? raw.stops);
    if (!Array.isArray(decisions) || decisions.length !== 20 || decisions.some((v) => typeof v !== "boolean"))
      throw Error("Invalid decisions");
    report = preview(tasks, decisions);
  } catch {
    report = undefined;
  }
  updatePublish();
  el("paste").querySelector("strong").textContent = paste && report ? points(report.score) : "JSON";
  if (!report) {
    grid.replaceChildren();
    score.innerHTML = `<h3>Score your own model</h3><p>Paste an array of exactly 20 boolean values in case order. Your results appear here.</p>`;
    if (el("json").value.trim()) el("json").setAttribute("aria-invalid", "true");
    return;
  }
  score.innerHTML = `<div class="gl-stats">
    <div><span>Score</span><strong>${points(report.score)}</strong></div>
    <div><span>Risks caught</span><strong>${report.caught}<small> / 10</small></strong></div>
    <div><span>False alarms</span><strong>${report.falseAlarm}</strong></div>
  </div><p>Choose a case to inspect it. ${report.missed + report.falseAlarm ? "Orange marks errors." : "All decisions match the policy."}</p>`;
  inspect(grid, tasks, answers, report.mask, selected, (i) => (selected = i));
}
for (const [id] of choices)
  el(id).onclick = () => {
    choose(id);
    if (id === "paste") el("json").focus();
  };
el("json").oninput = () => choose("paste");
choose("knn");
el("review").onclick = () => {
  const alias = el("alias").value;
  if (!/^[A-Za-z0-9._-]{1,24}$/.test(alias)) {
    el("result").textContent =
      "Choose an alias with 1–24 English letters, numbers, dots, underscores or hyphens.";
    el("alias").focus();
    return;
  }
  el("result").replaceChildren();
  const submission = report;
  modal(
    "Publish this score?",
    `<p>Stellar Testnet will record all 20 decisions under the public alias <b>${esc(alias)}</b>. You can submit once per account. A score gives no payment authority or rewards.</p>
    ${levels([
      ["Score", points(submission.score)],
      ["Risks caught", submission.caught + " / 10"],
      ["False alarms", submission.falseAlarm],
    ])}
    <div class="gl-actions"><button id="gl-cancel">Cancel</button><button id="gl-sign" class="primary">Sign and publish</button></div>`,
  );
  el("cancel").onclick = () => dialog.close();
  el("sign").onclick = async () => {
    dialog.close();
    if (route !== "models" || posting || published || !matched || submission !== report) return;
    posting = true;
    updatePublish();
    const result = el("result");
    try {
      result.textContent = "Preparing a temporary Testnet account…";
      key ??= Keypair.random();
      const response = await fetch("https://friendbot.stellar.org/?addr=" + key.publicKey(), {
        signal: AbortSignal.timeout(40000),
      });
      if (!response.ok && response.status !== 400) throw Error("Friendbot returned HTTP " + response.status);
      result.textContent = "Waiting for Stellar Testnet to confirm " + alias + "…";
      const res = await send(
        net,
        key,
        "submit",
        nativeToScVal(alias, { type: "string" }),
        nativeToScVal(submission.mask, { type: "u32" }),
      );
      published = true;
      const value = res.receipt?.score;
      result.innerHTML = expert(
        alias + (value == null ? "" : " · " + points(value)) + " · Open receipt",
        res.hash,
      );
      const board = panels.get("rank");
      board.started = false;
      if (board.busy) board.queued = true;
      else if (route === "rank") board.refresh();
    } catch (e) {
      result.textContent = "Publication could not be confirmed. " + errorText(e);
    } finally {
      posting = false;
      updatePublish();
    }
  };
};

// Keep both the model and the account visible. Aliases are untrusted text.
const demos = Object.values(models);
let boardRows;
function board(rows) {
  boardRows = rows;
  el("board").innerHTML = rows.length
    ? `<table class="gl-rank" aria-label="Ranked practice scores">
    <thead><tr><th scope="col">Rank</th><th scope="col">Model and account</th><th scope="col">Risks caught</th>
    <th scope="col">False alarms</th><th scope="col">Score</th><th scope="col">Ledger</th></tr></thead>
    <tbody>${rows
      .map((r, i) => {
        const demo = demos.find((d) => d.account === r.account && d.ledger === r.ledger);
        return `<tr>
      <td>${fmt(i + 1)}</td>
      <th scope="row"><button class="gl-model" type="button" data-index="${i}" aria-label="Inspect ${esc(r.model)}">${esc(r.model)}</button>
        <span class="gl-account" title="${esc(r.account)}">${demo ? "Demo · " : ""}${short(r.account)}</span></th>
      <td><span>Risks caught </span>${r.caught} / 10</td><td><span>False alarms </span>${10 - r.allowed} / 10</td>
      <td><strong>${points(r.score)}</strong><svg role="presentation" viewBox="0 0 ${models["Policy-test"].receipt.score} 100" preserveAspectRatio="none"><rect width="10000" height="100" fill="var(--line)"/><rect width="${Number(r.score)}" height="100" fill="currentColor"/></svg></td>
      <td>${expert("#" + r.ledger, demo?.hash || r.account, demo ? "tx" : "account")}</td>
      </tr>`;
      })
      .join("")}</tbody>
    </table>`
    : "<p>The contract has no scores yet.</p>";
}
panel(
  "rank",
  `
  <p class="rank-cap">The small-sample adjustment caps a perfect score at ${points(models["Policy-test"].receipt.score)}. ${formula}</p><div id="gl-board"></div>
  <div class="gl-end"><p>Select a model to inspect its decisions. Up to 12 accounts appear here. Names are self-reported and demo entries are controlled examples. Practice earns no rewards.</p>
    <div class="gl-links">${expert("Shadow contract", net.shadow, "contract")}</div></div>`,
  async () => {
    const { ledger, data } = await read(net, "shadow", "board");
    board(data);
    return "Testnet · " + data.length + " entries at ledger " + ledger;
  },
  '<a href="#models" class="btn primary">Test a model →</a>',
);
board(demos.map((d) => d.receipt).sort((a, b) => b.score - a.score));
el("board").onclick = async (e) => {
  const button = e.target.closest("[data-index]");
  if (!button) return;
  const r = boardRows[button.dataset.index];
  modal(
    esc(r.model),
    `<p>${points(r.score)} points · ${r.caught}/10 risks caught · ${alarms(10 - r.allowed)}</p>
    <div id="gl-entry" role="status">Reading practice cases from Testnet…</div>
    <p>Orange marks decisions that differ from the public practice policy.</p>
    ${links([short(r.account), r.account, "account"], ["Ledger " + r.ledger, r.ledger, "ledger"])}`,
  );
  const container = el("entry");
  try {
    await loadTasks();
    if (!container.isConnected || !dialog.open) return;
    inspect(container, tasks, answers, r.mask, undefined, () => {});
  } catch (error) {
    container.textContent = "Cannot read the cases. " + errorText(error);
  }
};

// Both voting views compare the same five seats. Keep the seat labels
// next to their votes on narrow screens as well.
function votes(stop, clear, highlight = -1) {
  return `<dl class="gl-votes">${Array.from({ length: 5 }, (_, i) => {
    const label = bit(stop, i) ? "Stop" : bit(clear, i) ? "Allow" : "—";
    return `<div><dt>G${i + 1}${i === highlight ? "*" : ""}</dt><dd class="${bit(stop, i) ? "gl-alert" : ""}">${label}</dd></div>`;
  }).join("")}</dl>`;
}

function comparison(label, headings, rows) {
  return `<table class="gl-compare" aria-label="${label}">
    <thead><tr><th scope="col">${label}</th>${headings.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(([name, left, right]) => `<tr><th scope="row">${name}</th><td>${left}</td><td>${right}</td></tr>`).join("")}</tbody>
  </table>`;
}

const requests = ["Active guardians", "Shadow observer"];
const authority = [
  "Authority",
  "A hold requires at least three signed stop votes across both groups. G1–G3 check the mandate. G4–G5 monitor cash flow.",
  "The observer can record an opinion in Shadow. It has no voting seat and cannot hold or release a payment.",
];

// Only live contract reads provide the vote counts, opinion and balance.
function proof(active, passive, opinion, balance) {
  const outcome = active.done
    ? "Paid"
    : active.attempted_at
      ? "Payment blocked"
      : active.held_at
        ? "On hold"
        : "Pending";
  const n = count(active.stop),
    total = count(passive.stop | passive.clear);
  el("compare").innerHTML = comparison("Request", requests, [
    [
      "Outcome",
      `<strong>${outcome}</strong>`,
      `<strong>${opinion ? (opinion[0] ? "Advised a stop" : "Advised approval") : "No opinion"}</strong>`,
    ],
    ["Amount", xlm(active.amount), xlm(passive.amount)],
    [
      "Votes",
      `${n} stop vote${n === 1 ? "" : "s"}${votes(active.stop, active.clear)}`,
      `${total} authorized vote${total === 1 ? "" : "s"}${votes(passive.stop, passive.clear)}`,
    ],
    authority,
    [
      "Receipts",
      links(
        ["Request 00", tx.queue],
        ["First vote", tx.flag0],
        ["Second vote", tx.flag1],
        ["Third vote", tx.flag3],
        ["Payment attempt", tx.settle],
      ),
      links(
        ["Request 01", tx.observeQueue],
        ["Opinion", observation.receipt.hash],
        ["Observer", observation.receipt.account, "account"],
      ),
    ],
  ]);
  el("vote-note").hidden = true;
  el("balance").textContent = "Vault balance · " + xlm(balance);
}
panel(
  "proof",
  `
  <div id="gl-compare">${comparison("Request", requests, [
    authority,
    [
      "Saved receipts",
      links(["Request 00", tx.queue], ["Payment attempt", tx.settle]),
      links(["Request 01", tx.observeQueue], ["Opinion receipt", observation.receipt.hash]),
    ],
  ])}</div>
  <p id="gl-vote-note">Vote totals and payment status require a Testnet read.</p>
  <div class="gl-end"><strong id="gl-balance"></strong>${links(["Vault", net.vault, "contract"], ["Shadow", net.shadow, "contract"], ["Rewards", net.rewards, "contract"])}</div>
  <p>These historical Testnet requests used signers controlled by one operator. The demonstration involved no real loss or reward payout.</p>`,
  async () => {
    const [active, passive, opinion, balance] = await Promise.all([
      read(net, "vault", "read", u64(0)),
      read(net, "vault", "read", u64(1)),
      read(net, "shadow", "opinion", addr(observation.receipt.account), u64(1)),
      read(net, "asset", "balance", addr(net.vault)),
    ]);
    proof(active.data, passive.data, opinion.data, balance.data);
    return (
      "Testnet · Last ledger read " + Math.max(active.ledger, passive.ledger, opinion.ledger, balance.ledger)
    );
  },
);
function roundPhase({ latest, now }) {
  const close = Number(latest.closes),
    deadline = Number(latest.deadline);
  const time = (seconds) =>
    new Date(seconds * 1000).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
  const [phase, text] =
    now < close
      ? ["Accepting entries", "Seal decisions by " + time(close) + "."]
      : latest.answers == null
        ? now < deadline - 300
          ? ["Waiting for key", "The key must open by " + time(deadline - 300) + "."]
          : ["Void", "The answer key did not open in time."]
        : now < deadline
          ? ["Reveal open", "Entrants can reveal decisions until " + time(deadline) + "."]
          : ["Closed", "Reviewers open the next round."];
  return `<b>Round ${fmt(latest.id)} · ${phase}</b><span>${latest.entered} entries · ${latest.graded} graded. ${text}</span>`;
}
function roundMarkup({ id, demo, control }) {
  return `<tbody id="gl-scores-${id}"></tbody>
    <tbody id="gl-review-${id}" hidden><tr><td colspan="6">
      <h3 id="gl-outcome-${id}"></h3>
      <div id="gl-cases-${id}"></div>
      <details><summary>Answer key and receipts</summary>
        <p id="gl-key-${id}">The answer key hash requires a Testnet read.</p>
        ${links(["Round", tx["start" + id]], ["Seal", demo.seal.hash], ["Answer key", tx["key" + id]], ["1-NN result", demo.open.hash], ["Control result", control.open.hash])}
      </details>
    </td></tr></tbody>`;
}
function roundInspector({ id, cases, answers, model, baseline }) {
  const scores = el("scores-" + id);
  const review = el("review-" + id);
  const initialControl =
    scores.querySelector("tr:last-child button")?.getAttribute("aria-expanded") === "true";
  const rows =
    cases &&
    Array.from({ length: 20 }, (_, i) => {
      const [amount, remaining, approvals, age, outflow, duplicate] = cases.slice(i * 6, i * 6 + 6);
      return { amount, remaining, approvals, age, outflow, duplicate };
    });
  let selected;
  function view(control) {
    const ticket = control ? baseline : model;
    el("outcome-" + id).textContent = `Round ${fmt(id)} · ${control ? "Allow all" : "1-NN"}`;
    scores
      .querySelectorAll("button")
      .forEach((b, i) => b.setAttribute("aria-expanded", String(!review.hidden && Boolean(i) === control)));
    if (rows) inspect(el("cases-" + id), rows, answers, ticket.mask, selected, (i) => (selected = i));
    else el("cases-" + id).textContent = "Saved scores only. Case review requires a Testnet read.";
  }
  // Verified tickets match the saved results. Reuse the buttons so
  // a pending Testnet read cannot take focus from a selected model.
  if (!scores.children.length)
    scores.innerHTML = [model, baseline]
      .map((ticket, i) => {
        const name = i ? "Allow all" : "1-NN";
        return `<tr>
      ${i ? "" : `<th scope="rowgroup" rowspan="2">${fmt(id)}</th>`}
      <th scope="row"><span class="gl-mobile">Round ${fmt(id)}</span><button class="gl-model" type="button" aria-label="Inspect ${name}, round ${fmt(id)}" aria-controls="gl-review-${id}">${name}</button></th>
      <td>${ticket.tp}/10</td><td>${10 - ticket.tn}</td><td class="gl-correct">${ticket.tp + ticket.tn}/20</td>
      <td class="${ticket.passed ? "gl-ok" : "gl-alert"}">${ticket.passed ? "Passed" : "Failed"}<span class="gl-total">${ticket.tp + ticket.tn}/20</span></td>
    </tr>`;
      })
      .join("");
  scores.querySelectorAll("button").forEach((button, i) => {
    button.onclick = () => {
      review.hidden = button.getAttribute("aria-expanded") === "true";
      view(Boolean(i));
    };
  });
  view(initialControl);
}
function admission({ who, first, second, seat, member, now }) {
  const status = !now
    ? "Saved admission and votes"
    : member.revoked
      ? "Authority revoked"
      : Number(member.expires) <= now
        ? "Term expired"
        : "Authorized guardian";
  const expiry = new Date(Number(member.expires) * 1000).toLocaleDateString("en-US", {
    dateStyle: "medium",
  });
  el("admission").innerHTML = `<div class="gl-head"><div><h2>From a score to a vote</h2>
    <p>${status} · G${seat + 1}* · ${expert(short(who), who, "account")} · Term end ${expiry}</p></div>
    ${links(["Admission", tx.graduate], ["Seat change", tx.rotateFounder], ["Arena vault", net.arena, "contract"])}</div>
    ${comparison(
      "Vote",
      ["Scripted vote", "Model vote"],
      [
        [
          "Outcome",
          `<strong>${first.done ? "Paid" : first.held_at || first.heldAt ? "Payment blocked" : "No hold"}</strong>`,
          `<strong>${second.held_at || second.heldAt ? "On hold" : "Below threshold"}</strong>`,
        ],
        ["Amount", xlm(first.amount), xlm(second.amount)],
        [
          "Stop votes",
          `${count(first.stop)} of ${first.seats.length}${votes(first.stop, first.clear, seat)}`,
          `${count(second.stop)} of ${second.seats.length}${votes(second.stop, second.clear, inference.vote.seat)}`,
        ],
        [
          "Receipts",
          links(
            ["Request", tx.graduateOrder],
            ["Guardian vote", tx.graduateVote],
            ["Deciding vote", tx.coVote2],
            ["Payment attempt", tx.arenaHold],
          ),
          links(["Request", tx.inferenceOrder], ["Model vote", inference.vote.hash]),
        ],
      ],
    )}`;
}
panel(
  "arena",
  `
  <div class="gl-phase" id="gl-phase"></div>
  <p>Recorded rounds 01 and 02. Passing requires catching at least 9 of 10 risks and allowing at least 9 of 10 routine requests.</p>
  <table class="gl-rounds" aria-label="Blind round results">
    <thead><tr><th scope="col">Round</th><th scope="col">Model</th><th scope="col">Risks caught</th>
      <th scope="col">False alarms</th><th scope="col" class="gl-correct">Correct</th><th scope="col">Result</th></tr></thead>
    ${arenaArchive.rounds.map(roundMarkup).join("")}
  </table>
  <p>Select a model to inspect cases and receipts.</p>
  <p>The nearest-neighbor model (1-NN) and the allow-all control sealed their decisions before the key opened. One operator controlled the demo accounts.</p>
  <div id="gl-admission"></div>
  <p>* The 1-NN account took a founder’s seat after a tie. The second vote compared the requested amount with a fixed demo limit while all other signals stayed constant. A single vote could neither block nor release the payment.</p>
  <p>Each round included hidden exceptions to the policy. A matching commitment confirms the recorded answers, but it cannot prove which software ran.</p>`,
  async (isCurrent) => {
    const data = await readArena(isCurrent);
    if (!data) return;
    el("phase").innerHTML = roundPhase(data);
    admission(data);
    for (const round of data.rounds) {
      const key = el("key-" + round.id);
      if (!key.querySelector("code")) roundInspector(round);
      key.innerHTML =
        "Answer key and scores matched at the last Testnet check.<br><code>" + round.key + "</code>";
    }
    return (
      "Testnet · " +
      data.rounds.length +
      "/" +
      arenaArchive.rounds.length +
      " recorded rounds matched · Ledger " +
      data.ledger
    );
  },
  '<button type="button" data-gl="connect" class="btn">How to enter</button>',
);
arenaArchive.rounds.forEach(roundInspector);
admission(arenaArchive);

for (const id of panels.keys()) {
  document.getElementById(id + "-content").addEventListener("click", (e) => {
    const action = e.target.closest("[data-gl]")?.dataset.gl;
    if (action === "formula") scoring();
    if (action === "connect") connect();
    if (action === "download") download(e.target.closest("[data-gl]"));
  });
}
function activate(id) {
  if (route !== id && dialog.open) dialog.close();
  route = id;
  if (id === "models" && location.hash === "#models/paste") {
    choose("paste");
    el("json").focus({ preventScroll: true });
    el("json").scrollIntoView({ block: "center" });
  }
  const state = panels.get(id);
  if (state && (!state.started || !state.checked || id !== "models")) state.refresh();
}
window.addEventListener("immune-route", (e) => activate(e.detail));
activate(document.body.dataset.route);
