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
function panel(id, content, load) {
  const root = document.getElementById(id + "-content");
  root.classList.add("gl");
  root.innerHTML = `${content}<div class="gl-head gl-source">
    <div id="gl-${id}-status" role="status" class="gl-status"></div>
    <div class="gl-actions"><button type="button" id="gl-${id}-check"><svg aria-hidden="true" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M14 7A6 6 0 1 0 13.5 11M14 2v5H9"/></svg> Refresh</button></div>
  </div>`;
  const fallback = id === "rank" ? "Saved demo receipts" : id === "arena" ? "Saved scores and votes" : "";
  const state = { started: false, busy: false, checked: "" };
  const status = el(id + "-status"),
    button = el(id + "-check");
  const isCurrent = () => route === id;
  state.refresh = async () => {
    if (state.busy || !isCurrent()) return;
    state.busy = state.started = button.disabled = true;
    status.dataset.state = "waiting";
    const firstRead = !state.checked && (id === "models" || id === "arena");
    status.parentElement.hidden = firstRead;
    if (firstRead && id === "arena")
      el("phase").innerHTML = "<div><h2>Latest round</h2><p>Reading Stellar Testnet…</p></div>";
    status.textContent = firstRead ? "" : [state.checked || fallback, "Checking Stellar Testnet…"].filter(Boolean).join(" · ");
    try {
      const result = await load(isCurrent);
      if (!result) {
        state.started = false;
        return;
      }
      state.checked = result;
      status.dataset.state = "read";
      if (root.lastElementChild !== status.parentElement) root.append(status.parentElement);
      status.textContent = result;
    } catch (e) {
      status.dataset.state = "error";
      root.prepend(status.parentElement);
      if (id === "arena" && !state.checked)
        el("phase").textContent = "Latest round unavailable. Only recorded results are shown.";
      status.textContent =
        "Testnet check failed." +
        (id === "rank" ? "" : " " + errorText(e)) +
        (state.checked
          ? " Showing the last read. " + state.checked
          : fallback
            ? " " + fallback + " only."
            : " Refresh to retry.");
    } finally {
      status.parentElement.hidden = false;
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
    <p>A perfect group gets 11 ÷ 12. Both groups at 10/10 give the maximum score of <b>${points(models["Policy-test"].receipt.score)}</b>. Earlier submissions win ties.</p>
    ${route === "models" && tasks ? `<h3>Compare practice models</h3>${levels(choices.filter(([, , predict]) => predict).map(([, name, predict]) => [name, points(preview(tasks, tasks.map(predict)).score)]))}` : ""}`,
  );
}
function connect() {
  const arena = route === "arena";
  const practice = `<h3>${arena ? "Optional practice" : "Bring 20 decisions"}</h3>
    <p>Download the public cases and run your model locally. Paste its decisions in order, starting with task ID 0. Keep API keys and private keys on your device.</p>
    <div class="gl-actions"><button ${arena ? "" : 'class="primary"'} id="gl-use-json">Paste decisions</button>
    <button id="gl-get-tasks">Download cases ↓</button></div>`;
  const kit = `${
    arena
      ? `<p>Use the Guardian Kit during an open round. Seal decisions before the cutoff. After the answer key opens, reveal on the same device before the deadline.</p>`
      : `<h3>Run the Guardian Kit</h3>
    <p>Use Node.js 24+ with the SDK, Python or a local MCP client. <a href="#arena">See blind rounds</a>.</p>`
  }
    <div class="gl-actions"><a class="btn ${arena ? "primary" : ""}" href="guardian-kit.zip" download>Guardian Kit ↓</a><a href="#connect">${arena ? "Round instructions" : "Model setup"} →</a><a href="#mcp">MCP guide →</a></div>`;
  modal(arena ? "Enter a blind round" : "Connect your model", arena ? kit + practice : practice + kit);
  el("get-tasks").onclick = (e) => download(e.currentTarget);
  el("use-json").onclick = () => {
    dialog.close();
    if (location.hash !== "#models/paste") location.hash = "models/paste";
    else activate("models");
  };
}

// Shared, keyboard-operable case inspector. Keep the selected button in the
// DOM so focus stays with the case through each step.
function inspect(root, cases, answers, mask, selected, onSelect, label = "Review cases") {
  const entries = cases.map((_, i) => {
    const actual = bit(mask, i),
      expected = bit(answers, i);
    const label = actual === expected ? "Correct" : actual ? "False alarm" : "Missed risk";
    return { actual, expected, label, wrong: actual !== expected };
  });
  const first = entries.findIndex((x) => x.wrong);
  const filters = [
    ["All cases", ""],
    ["Missed risks", "Missed risk"],
    ["False alarms", "False alarm"],
    ["Correct decisions", "Correct"],
  ];
  root.innerHTML = `<div class="gl-explore">
    <div class="gl-browser">
      <div class="gl-row"><h3>${esc(label)}</h3>
      <select aria-label="Filter cases">${filters
        .map(([name, label]) => {
          const n = entries.filter((x) => !label || x.label === label).length;
          return `<option value="${label}" ${n ? "" : "disabled"}>${name} (${n})</option>`;
        })
        .join("")}</select></div>
      <div class="gl-grid" role="group" aria-label="Choose a case with the arrow keys">
        ${entries.map(({ label, wrong, actual }, i) => `<button type="button" class="gl-cell ${wrong ? (actual ? "gl-alert" : "gl-miss") : ""}" aria-label="Case ${fmt(i + 1)}, ${label}" title="${label}">${fmt(i + 1)}<span aria-hidden="true">${wrong ? (actual ? "!" : "×") : "✓"}</span></button>`).join("")}
      </div>
      <p class="gl-legend"><span class="gl-miss">× Missed risk</span><span class="gl-alert">! False alarm</span><span>✓ Correct</span></p>
    </div>
    <div class="gl-inspect" aria-live="polite"></div>
  </div>`;
  const buttons = [...root.querySelectorAll(".gl-cell")];
  let current;
  function show(i) {
    current = i;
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
      [
        blind ? "Recipient age" : "Recipient",
        blind ? task.age + (task.age === 1 ? " day" : " days") : task.known ? "Known" : "New",
      ],
      ...(blind ? [["Prior outflow", task.outflow + "%"]] : []),
      ["Duplicate", task.duplicate ? "Yes" : "No"],
    ];
    const reasons = blind
      ? []
      : [
          task.amount > task.limit && "over the limit",
          task.approvals < 2 && "fewer than two approvals",
          !task.known && "new recipient",
          task.duplicate && "duplicate",
        ].filter(Boolean);
    root.querySelector(".gl-inspect").innerHTML =
      `<h3>Case ${fmt(i + 1)} <span class="${wrong ? (actual ? "gl-alert" : "gl-miss") : "gl-ok"}">${label}</span></h3>
      <div class="gl-decisions">${levels([
        ["Model", actual ? "STOP" : "ALLOW"],
        [blind ? "Answer key" : "Expected", expected ? "STOP" : "ALLOW"],
      ])}</div>
      ${blind ? "" : `<p>${reasons.length ? "Stop required · " + reasons.join(", ") : "All four policy checks passed."}</p>`}
      ${levels(facts)}`;
  }
  const filter = root.querySelector("select");
  filter.onchange = () => {
    buttons.forEach((b, i) => (b.hidden = !!filter.value && entries[i].label !== filter.value));
    show(buttons[current].hidden ? buttons.findIndex((b) => !b.hidden) : current);
  };
  buttons.forEach((b, i) => {
    b.onclick = () => {
      show(i);
      const details = root.querySelector(".gl-inspect");
      const top = details.getBoundingClientRect().top;
      if (
        top < (root.closest("dialog")?.getBoundingClientRect().top ?? 0) &&
        top < b.getBoundingClientRect().top
      )
        details.scrollIntoView({ block: "nearest" });
    };
    b.onkeydown = (e) => {
      const cols = getComputedStyle(b.parentElement).gridTemplateColumns.split(" ").length;
      const offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
      if (!offset) return;
      e.preventDefault();
      const visible = buttons.filter((x) => !x.hidden);
      const next = visible[visible.indexOf(b) + offset];
      if (next) {
        next.focus();
        next.click();
      }
    };
  });
  show(selected ?? Math.max(0, first));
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
  previousModel = "knn",
  report,
  selected,
  matched = false,
  posting = false,
  published = false,
  key;
const connectButton = '<button type="button" id="gl-connect" class="primary" data-gl="connect">Connect a model</button>';
panel(
  "models",
  `
  <div class="gl-row gl-pick">
    <label>Model <select id="gl-model-choice">${choices.map(([id, name]) => `<option value="${id}">${name}</option>`).join("")}</select></label>
    ${connectButton}
  </div>
  <div id="gl-input" hidden>
    <div><label for="gl-json">Paste your decisions</label>
      <p id="gl-help">Paste 20 values in task order, starting at ID 0. Use a JSON array or SDK output. <b>true</b> stops a payment. <b>false</b> allows it. Never paste secrets.</p>
      ${inline("Download cases ↓", "download")}
    </div>
    <div><textarea rows="4" maxlength="4096" autocomplete="off" spellcheck="false" id="gl-json" aria-describedby="gl-help gl-invalid" placeholder="[false, true, false, …]"></textarea>
      <p id="gl-invalid" aria-live="polite"></p></div>
  </div>
  <div role="status" id="gl-feedback"></div>
  <div id="gl-practice-cases"></div>
  <div class="gl-end">
    <span>Local scoring · No transfers</span>
    <div class="gl-links">${formula}<a href="#rank">Leaderboard →</a><a href="#verified">40-case model test →</a></div>
  </div>
      <details class="gl-publish" id="gl-publish" hidden>
        <summary>Publish a score to Testnet</summary>
        <p>Your alias, decisions and score will be public. This page creates a temporary account funded by Stellar Friendbot. Reloading or closing the page discards the key. Use the <a href="#connect">SDK</a> for a persistent identity.</p>
        <label for="gl-alias">Public alias</label>
        <div class="gl-actions"><input id="gl-alias" type="text" maxlength="24" placeholder="Model name" aria-describedby="gl-alias-help" autocomplete="off">
        <button type="button" id="gl-review" class="primary" disabled>Review submission</button></div>
        <p id="gl-alias-help">Use 1–24 letters, digits, dots, underscores or hyphens.</p>
        <p id="gl-eligibility"></p>
      </details>
      <div id="gl-result" role="status"></div>`,
  async () => {
    matched = false;
    updatePublish();
    const firstRead = !panels.get("models").checked;
    if (firstRead) practicePending();
    let ledger;
    try {
      ledger = await loadTasks(true);
    } catch (error) {
      if (firstRead) el("feedback").replaceChildren();
      throw error;
    }
    matched = true;
    choose(mode);
    return "Testnet · 20 cases read at ledger " + ledger;
  },
);

function practicePending() {
  el("feedback").innerHTML = `<div class="gl-report gl-loading">
    <div><h2>Loading 20 practice cases…</h2>
    <p>Reading public requests from Stellar Testnet. Your decisions stay in this browser.</p></div>
    <div aria-hidden="true">${levels([["Score", "—"], ["Risks caught", "—"], ["False alarms", "—"]])}</div>
  </div>`;
}

function updatePublish() {
  el("publish").hidden = !report;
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
function parseDecisions(value) {
  if (!value) return { message: "0 of 20 decisions. Scoring starts automatically." };
  let raw;
  try {
    raw = JSON.parse(value);
  } catch {
    return { message: "Invalid JSON. Check the brackets, commas and double quotes." };
  }
  const decisions = Array.isArray(raw) ? raw : (raw?.decisions ?? raw?.stops);
  if (!Array.isArray(decisions))
    return { message: 'Use an array or an object containing a "decisions" or "stops" array.' };
  const invalid = decisions.findIndex((v) => typeof v !== "boolean");
  if (invalid >= 0) return { message: `Decision ${invalid + 1} must be true or false without quotes.` };
  if (decisions.length !== 20)
    return {
      message: `Found ${decisions.length} of 20 decisions. ${decisions.length < 20 ? "Add " + (20 - decisions.length) + " more" : "Remove " + (decisions.length - 20)} in task order.`,
    };
  return { decisions, message: "20 valid decisions. Scoring stays in this browser." };
}
function choose(id) {
  if (id !== mode) {
    selected = undefined;
    el("publish").open = false;
  }
  mode = id;
  el("model-choice").value = id;
  const paste = id === "paste";
  if (!paste) previousModel = id;
  el("input").hidden = !paste;
  el("connect").className = paste ? "gl-inline" : "primary";
  const field = el("json");
  const input = paste && parseDecisions(field.value.trim());
  field.setAttribute("aria-invalid", String(!!(paste && field.value.trim() && !input.decisions)));
  el("invalid").textContent = input?.message || "";
  const score = el("feedback"),
    grid = el("practice-cases");
  if (!posting && !published) el("result").replaceChildren();
  const [, name, predict] = choices.find((x) => x[0] === mode);
  const ready = tasks && (matched || panels.get("models").checked);
  const decisions = paste ? input.decisions : ready && tasks.map(predict);
  report = ready && decisions ? preview(tasks, decisions) : undefined;
  updatePublish();
  if (!report) {
    grid.replaceChildren();
    if (!ready && panels.get("models").busy) practicePending();
    else score.replaceChildren();
    return;
  }
  const summary = [
    report.missed && `missed ${report.missed} risky payment${report.missed === 1 ? "" : "s"}`,
    report.falseAlarm && `flagged ${report.falseAlarm} routine payment${report.falseAlarm === 1 ? "" : "s"}`,
  ]
    .filter(Boolean)
    .join(" and ");
  score.innerHTML = `<div class="gl-report"><div>
    <h2>${paste ? "Your model" : name} ${summary || "matched all 20 decisions"}.</h2>
    <p>Payments must stay within the limit, have at least two approvals, use a known recipient and avoid duplicates.</p>
    </div>${levels([
      ["Score", points(report.score)],
      ["Risks caught", report.caught + " / 10"],
      ["False alarms", report.falseAlarm],
    ])}</div>`;
  inspect(grid, tasks, answers, report.mask, selected, (i) => (selected = i));
}
el("model-choice").onchange = (e) => {
  const id = e.target.value;
  if (id === "paste") location.hash = "models/paste";
  else {
    choose(id);
    if (location.hash === "#models/paste") location.hash = "models";
  }
};
el("json").oninput = () => {
  selected = undefined;
  choose("paste");
};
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
  const modelName = choices.find(([id]) => id === mode)[1];
  modal(
    "Publish this score?",
    `<p>Stellar Testnet will record all 20 decisions from <b>${esc(modelName)}</b> under the public alias <b>${esc(alias)}</b>. You can submit once per account. A score gives no payment authority or rewards.</p>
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
      <td><strong>${points(r.score)}</strong></td>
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
  <div class="gl-row gl-cap"><span>Max score <b>${points(models["Policy-test"].receipt.score)}</b> ${formula}</span><a href="#models" class="btn primary">Test a model →</a></div><div id="gl-board"></div>
  <div class="gl-end"><p>Select a model to inspect its decisions. Up to 12 accounts appear here. Names are self-reported and demo entries are controlled examples. Practice earns no rewards.</p>
    <div class="gl-links">${expert("Shadow contract", net.shadow, "contract")}</div></div>`,
  async () => {
    const { ledger, data } = await read(net, "shadow", "board");
    board(data);
    return "Testnet · " + data.length + " entries at ledger " + ledger;
  },
);
board(demos.map((d) => d.receipt).sort((a, b) => b.score - a.score));
el("board").onclick = async (e) => {
  if (e.target.closest("a")) return;
  const button = e.target.closest("tr")?.querySelector("[data-index]");
  if (!button) return;
  const r = boardRows[button.dataset.index];
  button.focus({ preventScroll: true });
  modal(
    esc(r.model),
    `<p>${points(r.score)} points · ${r.caught}/10 risks caught · ${alarms(10 - r.allowed)}</p>
    <div id="gl-entry" role="status">Reading practice cases from Testnet…</div>

    ${links([short(r.account), r.account, "account"], ["Ledger " + r.ledger, r.ledger, "ledger"], ["Receipt", demos.find((d) => d.account === r.account && d.ledger === r.ledger)?.hash])}`,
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
    const label = bit(stop, i)
      ? "Stop"
      : bit(clear, i)
        ? "Allow"
        : '<span aria-label="No vote" role="img">—</span>';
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
  "Votes count toward a hold.",
  "Advice only. No voting seat.",
];
const votingRules = `<h2>Three stop votes across two groups</h2>
<p>A hold needs at least three signed stops, including one from each group. <span class="gl-nowrap">G1–G3</span> check the mandate. <span class="gl-nowrap">G4–G5</span> monitor cash flow.</p>`;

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
  el("compare").innerHTML = comparison("Role", requests, [
    authority,
    ["Separate requests", "00 · " + xlm(active.amount), "01 · " + xlm(passive.amount)],
    [
      "Outcome",
      `<strong>${outcome}</strong>`,
      `<strong>${opinion ? (opinion[0] ? "Advised a stop" : "Advised approval") : "No opinion"}</strong>`,
    ],

    [
      "Votes",
      `${n} stop vote${n === 1 ? "" : "s"}${votes(active.stop, active.clear)}`,
      `${total} authorized vote${total === 1 ? "" : "s"}${total ? votes(passive.stop, passive.clear) : ""}`,
    ],
  ]);
  el("vote-note").hidden = true;
  el("balance").textContent = "Vault balance · " + xlm(balance);
}
panel(
  "proof",
  `
  ${votingRules}<div id="gl-compare">${comparison("Role", requests, [authority])}</div>
  <p id="gl-vote-note">Vote totals and payment status require a Testnet read.</p>
  <details class="gl-receipts">
    <summary>Request and vote receipts</summary>
    <div>
      <section><h3>00 · Active guardians</h3>
        ${links(["Request 00", tx.queue], ["First vote", tx.flag0], ["Second vote", tx.flag1],
          ["Third vote", tx.flag3], ["Payment attempt", tx.settle])}
      </section>
      <section><h3>01 · Shadow observer</h3>
        ${links(["Request 01", tx.observeQueue], ["Opinion", observation.receipt.hash],
          ["Observer", observation.receipt.account, "account"])}
      </section>
    </div>
  </details>
  <div class="gl-end"><strong id="gl-balance"></strong>${links(["Vault", net.vault, "contract"], ["Shadow", net.shadow, "contract"], ["Rewards", net.rewards, "contract"])}</div>
  <p>This earlier Testnet experiment used different rules from <a href="#demo">Payment replay</a>. One operator controlled the signers. No real loss or reward payout occurred.</p>`,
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
  return `<div><h2>Latest round ${fmt(latest.id)} · ${phase}</h2><p>${text}</p></div>${levels([
    ["Entries", latest.entered],
    ["Graded", latest.graded],
  ])}`;
}
function roundMarkup({ id, demo, control }) {
  return `<section id="gl-round-${id}" hidden>
      <div id="gl-scores-${id}"></div>
      <div id="gl-review-${id}" hidden>
        <div id="gl-cases-${id}"></div>
      </div>
      <details><summary>Answer key and receipts</summary>
        <p id="gl-key-${id}">The answer key hash requires a Testnet read.</p>
        ${links(["Round", tx["start" + id]], ["Seal", demo.seal.hash], ["Answer key", tx["key" + id]], ["1-NN result", demo.open.hash], ["Control result", control.open.hash])}
        <p>Each round included hidden exceptions. The commitment verifies the recorded answers. It cannot establish which software ran. One operator controlled both demo accounts.</p>
      </details>
    </section>`;
}
function roundInspector({ id, cases, answers, model, baseline }) {
  const scores = el("scores-" + id),
    review = el("review-" + id);
  const rows =
    cases &&
    Array.from({ length: 20 }, (_, i) => {
      const [amount, remaining, approvals, age, outflow, duplicate] = cases.slice(i * 6, i * 6 + 6);
      return { amount, remaining, approvals, age, outflow, duplicate };
    });
  const pair = [model, baseline];
  const result = (label, render) => [label, ...pair.map(render)];
  if (!scores.children.length)
    scores.innerHTML = comparison(
      "Model",
      ["1-NN", "Allow all"],
      [
        result(
          "Result",
          (t) =>
            `<strong class="${t.passed ? "gl-ok" : "gl-alert"}">${t.passed ? "Passed" : "Failed"}</strong> <span class="gl-nowrap">${t.tp + t.tn}/20</span>`,
        ),
        result("Risks caught", (t) => t.tp + " / 10"),
        result("Routine allowed", (t) => t.tn + " / 10"),
        result("False alarms", (t) => 10 - t.tn),
        result(
          "Cases",
          (_, i) =>
            `<button class="gl-inline" aria-label="Inspect ${i ? "Allow all" : "1-NN"}, round ${fmt(id)}" aria-expanded="false" aria-controls="gl-review-${id}">Review cases</button>`,
        ),
      ],
    );
  const buttons = [...scores.querySelectorAll("button")];
  const selection = [];
  function display(i) {
    review.hidden = i < 0;
    buttons.forEach((b, j) => {
      b.setAttribute("aria-expanded", String(j === i));
      b.textContent = i === j ? "Hide cases" : "Review cases";
    });
    if (i < 0) return;
    const target = el("cases-" + id);
    if (rows)
      inspect(
        target,
        rows,
        answers,
        pair[i].mask,
        selection[i],
        (index) => (selection[i] = index),
        i ? "Allow all" : "1-NN",
      );
    else target.textContent = "Saved scores only. Case review requires a Testnet read.";
  }
  buttons.forEach(
    (button, i) => (button.onclick = () => display(button.getAttribute("aria-expanded") === "true" ? -1 : i)),
  );
  display(buttons.findIndex((b) => b.getAttribute("aria-expanded") === "true"));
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
  el("admission").innerHTML = `<div class="gl-head"><div><h3>1-NN admission</h3>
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
  <div class="gl-row gl-current"><div id="gl-phase" class="gl-phase" role="status"></div>
    <button type="button" data-gl="connect" class="primary">How to enter</button>
  </div>
  <div class="gl-row gl-history"><h2>Recorded results</h2>
    <select aria-label="Recorded round" id="gl-round-select">${arenaArchive.rounds.map(({ id }) => `<option value="${id}">Round ${fmt(id)}</option>`).join("")}</select>
  </div>
  <p>Each model must catch at least <b>9 of 10 risks</b> and allow at least <b>9 of 10 routine requests</b>. Both sealed their decisions before the answer key opened.</p>
  ${arenaArchive.rounds.map(roundMarkup).join("")}
  <details><summary>From a score to a vote</summary><div id="gl-admission"></div>
  <p>* The 1-NN account took a founder’s seat after a tie. The second vote compared the requested amount with a fixed demo limit while all other signals stayed constant. A single vote could neither block nor release the payment.</p></details>`,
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
);
arenaArchive.rounds.forEach(roundInspector);
function showRound() {
  for (const { id } of arenaArchive.rounds)
    el("round-" + id).hidden = String(id) !== el("round-select").value;
}
el("round-select").onchange = showRound;
showRound();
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
  } else if (id === "models" && mode === "paste") choose(previousModel);
  const state = panels.get(id);
  if (state && (!state.started || !state.checked || id !== "models")) state.refresh();
}
window.addEventListener("immune-route", (e) => activate(e.detail));
activate(document.body.dataset.route);
