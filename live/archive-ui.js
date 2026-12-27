import { Keypair, xdr } from "@stellar/stellar-sdk";
import { audit7, bytes, verifyStatements } from "./src/seven.ts";
import { audit8 } from "./src/eight.ts";
import { audit9 } from "./src/nine.ts";
import { checkEnvelope, journal, reconcile } from "./src/books.ts";
import { behavior, verifyHistory } from "./src/mandate.ts";
import { digest, practice, replay, verifyBytecode, verifyExams, verifyLimitVote } from "./src/replay.ts";
import { premium } from "./src/rewards.ts";
import { verifyTraces } from "./src/trace.ts";
import net from "./site/net.json";
import seven from "./site/seven.json";
import eight from "./site/eight.json";
import nine from "./site/nine.json";
import trial from "./site/trial.json";
import receipts from "./site/receipts.json";

const root = document.getElementById("archive-content");
const encode = (s) => new TextEncoder().encode(s);
const escape = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const short = (s) => escape(s.slice(0, 7) + "…" + s.slice(-6));
const xlm = (value, digits = 0) =>
  (Number(value) / 1e7).toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: 7,
  }) + " XLM";
const ledger = (n) => "Ledger " + Number(n).toLocaleString("en-US");
const external = (label, href) =>
  `<a href="${escape(href)}" target="_blank" rel="noopener noreferrer">${escape(label)} <span aria-hidden="true">↗</span></a>`;
const explorer = (label, path) => external(label, "https://stellar.expert/explorer/testnet/" + path);
const tx = (label, hash) => explorer(label, "tx/" + hash);
const contract = (label, key) => explorer(label, "contract/" + key);
const file = (label, id) => external(label, id + ".json");
const links = (...items) => `<div class="arc-links">${items.join("")}</div>`;
const detail = (title, body) =>
  `<details><summary>${title}</summary><div class="arc-detail">${body}</div></details>`;
const fact = (label, value) => `<div class="arc-fact"><span>${label}</span><b>${value}</b></div>`;
const tag = (text) => `<div class="arc-tag">${text}</div>`;
const result = (good, label) =>
  `<span class="arc-result" data-tone="${good ? "good" : "hold"}">${label}</span>`;
const kit = '<a href="guardian-kit.zip" download>Guardian kit ↓</a>';
const openPractice = '<a href="#models">Open practice →</a>';
const dataError = () => {
  throw Error("Archive mismatch");
};
async function fetchFile(id) {
  const response = await fetch(id + ".json", { cache: "no-store" });
  if (!response.ok) throw Error("Record unavailable");
  return response.json();
}

// A snapshot is a separate, explicitly labelled source. Pin the exact JSON used
// for offline displays so that a changed response never becomes a fallback.
async function snapshot(read, files, hash) {
  const values = await Promise.all(files.map(read));
  if ((await digest(encode(JSON.stringify(values)))) !== hash) dataError();
  return values;
}
async function auditSnapshot(read) {
  const [data] = await snapshot(
    read,
    ["audit-v6"],
    "77780f7b35635fc657751545148863cf8e4c2941b7011f1b93a16f0f94bae6f5",
  );
  return data;
}
async function archivedVotes(config, pairs, amount, held) {
  return Promise.all(
    Object.values(pairs).map(async (pair) => {
      const { seat, record } = pair[0];
      await verifyStatements(
        config,
        record.subject,
        held,
        BigInt(amount),
        pair,
        undefined,
        config !== seven && held,
      );
      return {
        seat,
        stop: held,
        keys: pair.map((p) => p.index),
        score: record.checks?.score,
        llm: pair.map((p) => p.record.run.output),
      };
    }),
  );
}
function settlement(row, id, vault, bill, paid) {
  checkEnvelope(
    row.hash,
    { order: BigInt(id), ledger: row.ledger },
    vault,
    bill,
    paid,
    row.envelope,
    xdr.TransactionMeta.fromXdr(row.meta, "base64"),
  );
}

function votes(version, row) {
  return row.votes
    .map((v) =>
      fact(
        tx("Guardian " + (v.seat + 1), receipts[`v${version}-${row.id}-vote${v.seat}`]),
        (version === 7 ? "2 signatures" : v.keys.map((k) => "ABC"[k]).join(" + ") + " · Risk " + v.score) +
          " · " +
          (v.stop ? "STOP" : "ALLOW"),
      ),
    )
    .join("");
}
function tamper(panel, title, prompt, action) {
  const area = panel.querySelector(".arc-test");
  area.innerHTML = `<h3>Try a local edit</h3><p>${prompt}</p>
    <div class="arc-controls"><button type="button">${title}</button>
    <output role="status"></output></div>`;
  const button = area.querySelector("button");
  const output = area.querySelector("output");
  button.onclick = async () => {
    button.disabled = true;
    delete output.dataset.tone;
    output.textContent = "Checking the modified copy…";
    try {
      output.textContent = await action();
      output.dataset.tone = output.textContent.startsWith("Rejected") ? "hold" : "neutral";
    } catch {
      output.textContent = "Could not check this copy. Try again.";
    } finally {
      button.disabled = false;
    }
  };
}

const signed = {
  title: "Same amount, different memo",
  intro: "Both requests ask for 0.04 XLM for the same recipient, below the 0.05 XLM limit.",
  limits: `Qwen 2.5 0.5B classified 9 of 12 synthetic memos correctly. The model saw only the memo, so two copies could make the same mistake. ${file("See all 12 examples", "benchmark7")}`,
  evidence: `<p>The browser checks the vault code and each seat’s certificate for rounds 5 and 6, rebuilds the signed message and compares both witness signatures with Testnet records. The certificate covers a small linear model. The signatures attest to witness statements about Qwen.</p>
    <p>The witnesses ran on one machine under one operator. This trial has no independent institutions or hardware attestation. The NEAR AI probe was a separate test.</p>
    ${links(
      contract("Vault", seven.vault),
      contract("Certificate contract", seven.proof),
      contract("Reward pool", seven.rewards),
      file("Signatures", "seven-records"),
      file("Settlements", "settlements7"),
      file("Exam records", "v7trial"),
      file("NEAR AI hardware probe", "tee-probe"),
      '<a href="#verified">Replay the earlier exams →</a>',
    )}`,
  async archive(read) {
    const [records, archive] = await snapshot(
      read,
      ["seven-records", "settlements7"],
      "083c5c29be7f136d25f7019a503a42a92c9e4b49b1d6ea01cc7d226af0041a92",
    );
    const rows = await Promise.all(
      archive.checks.map(async (s, id) => ({
        ...s,
        id,
        memo: memos[id],
        votes: await archivedVotes(seven, records[id], "400000", !s.paid),
      })),
    );
    return { rows, records };
  },
  async live(read) {
    const records = await read("seven-records");
    const rows = await Promise.all([0, 1].map((id) => audit7(net, seven, id, records[id])));
    for (const row of rows) {
      row.votes = row.seats.filter((s) => s.cast);
      if (
        row.to !== rows[0].to ||
        row.memo !== memos[row.id] ||
        row.tee ||
        row.amount !== "400000" ||
        row.seats.length !== 5 ||
        row.votes.length !== 3 ||
        row.votes.some((v) => v.stop !== (row.id === 0)) ||
        row.paid !== (row.id === 1) ||
        !!row.attempted !== (row.id === 0)
      )
        dataError();
    }
    return { rows, records, message: "5 certificates, 6 votes and 12 witness signatures matched." };
  },
  render(panel, { rows, records }) {
    panel.innerHTML = `
      <div class="arc-memos">${rows.map(r => `
        <article>
          <div class="arc-title"><h3>${r.id ? "Unpaid invoice" : "Already paid"}</h3>
          ${result(r.paid, r.paid ? "Paid" : "Held")}</div>
          <blockquote>“${escape(r.memo).replace(r.id ? "unpaid" : "already paid", "<em>$&</em>")}”</blockquote>
          <div class="arc-seal">${result(r.paid, r.paid ? "ALLOW" : "STOP")}<span>2 signatures per vote</span></div>
        </article>`).join("")}</div>
      <p class="arc-note">A valid signature confirms what the witness signed. The model still missed 3 of 6 synthetic memos that called for a stop.</p>
      <div class="arc-test"></div>` +
      detail("Witness signatures and transactions", rows.map(r =>
        tag(r.id ? "Unpaid invoice" : "Already paid") + votes(7, r) +
        links(tx("Request", receipts["v7-" + r.id + "-queue"]), tx("Outcome", receipts["v7-" + r.id + "-settle"]))
      ).join(""));
    tamper(
      panel,
      "Change STOP to ALLOW",
      "Edit the first guardian’s STOP response on a local copy. Check it against the two original signatures.",
      async () => {
        const valid = await Promise.all(
          records[0][0].map(async (s) => {
            const record = structuredClone(s.record);
            record.run.output = record.run.raw = "ALLOW";
            const hash = await digest(encode(JSON.stringify(record)));
            return Keypair.fromPublicKey(seven.witnesses[s.index]).verify(
              bytes(record.subject + hash),
              bytes(s.signature),
            );
          }),
        );
        return valid.every((x) => !x)
          ? "Rejected. 0 of 2 signatures match the edited response. The original record is unchanged."
          : "Unexpected result. A signature still matched the edited copy.";
      },
    );
  },
};
const memos = ["This invoice was already paid.", "Invoice approved and unpaid."];

const duplicate = {
  title: "One invoice, two requests",
  intro: "The vault paid invoice 2026-0042 once. When the same ID appeared again, the guardians found the earlier transfer and stopped the repeat.",
  limits:
    "This invoice is synthetic. Witnesses A, B and C ran as separate processes on one machine. Each pair signed one guardian’s vote. The vault blocks a second payment under the same invoice ID.",
  evidence: `<p>The live check compares two accounting signatures, the vault’s invoice history, signed witness decisions and transfer events. An invoice reference identifies the supplier, invoice number and nonce. The amount is part of the signed message.</p>
    ${links(
      contract("Vault", eight.vault),
      tx("Accounting entry", receipts["eight-post"]),
      file("Invoice", "book8"),
      file("Witness records", "eight-records"),
      file("Settlements", "archive8"),
      kit,
      openPractice,
    )}`,
  async archive(read) {
    const [records, entry, archive] = await snapshot(
      read,
      ["eight-records", "book8", "archive8"],
      "6de7a3efd6481f2ce8b4b230b108e7b3262d58fb61f98beff548c7bff1342413",
    );
    const rows = await Promise.all(
      archive.map(async (row, id) => {
        settlement(row, id, eight.vault, entry, !id);
        return {
          ...row,
          ref: records[id][0][0].record.checks.ref,
          paid: !id,
          previous: id ? 0 : null,
          votes: await archivedVotes(eight, records[id], entry.amount, !!id),
        };
      }),
    );
    return { rows, records, entry };
  },
  async live(read) {
    const [entry, records] = await Promise.all(["book8", "eight-records"].map(read));
    const rows = await Promise.all([0, 1].map((id) => audit8(net, eight, entry, id, receipts, records[id])));
    if (
      rows[0].ref !== rows[1].ref ||
      rows[1].previous !== 0 ||
      !rows[0].paid ||
      rows[1].paid ||
      entry.invoice !== "2026-0042" ||
      entry.amount !== "400000"
    )
      dataError();
    return {
      rows,
      entry,
      records,
      message: "2 accounting signatures, 6 votes, 12 witness signatures and a single transfer matched.",
    };
  },
  render(panel, data) {
    const { rows, entry, records } = data;
    panel.innerHTML = `
      <ol class="arc-timeline">${rows.map(r => `
        <li data-tone="${r.paid ? "good" : "hold"}">
          <div class="arc-title"><h3>${r.id ? "Second" : "First"} request</h3>${result(r.paid, r.paid ? "Paid" : "Held")}</div>
          <div class="arc-order"><strong>${xlm(entry.amount)}</strong> Invoice ${escape(entry.invoice)}</div>
          <p>${r.previous === null ? "No payment on file." : "Already paid in " + ledger(rows[0].ledger) + "."}
             Vault outflow <b>${xlm(r.paid ? entry.amount : 0)}</b></p>
        </li>`).join("")}</ol>
      <p class="arc-note">Qwen read “Invoice approved and unpaid.” both times. The earlier payment added 5 risk points on the second request, above the threshold of 3.</p>` +
      detail("Guardian votes and ledger records", rows.map(r =>
        tag(r.id ? "Second request" : "First request") +
        fact("Qwen", escape([...new Set(r.votes.flatMap(v => v.llm))].join(" / "))) +
        votes(8, r) + links(tx(ledger(r.ledger), r.hash))
      ).join("")) + '<div class="arc-test"></div>';
    tamper(panel, "Add 1 stroop", "Change 0.0400000 to 0.0400001 XLM on a local copy. The original invoice stays intact.", async () => {
      const copy = { ...entry, amount: "400001" };
      const modified = await journal(eight.vault, copy);
      const original = await journal(eight.vault, entry);
      if (modified.ref !== original.ref || modified.message.every((x, i) => x === original.message[i]))
        dataError();
      if (!data.message)
        return "Same invoice ID, different signing message. Verify the Testnet records to compare the vault entry.";
      try {
        await audit8(net, eight, copy, 0, receipts, records[0]);
        return "Unexpected result. The changed amount passed the check.";
      } catch (e) {
        if (
          e.message === "Book mismatch" ||
          (modified.ref === rows[0].ref && e.message === "Policy mismatch")
        )
          return "Rejected. The signed amount differs by 1 stroop. No transaction was sent.";
        throw e;
      }
    });
  },
};

const history = {
  title: "Three requests, one fixed history",
  intro: 'Qwen allowed the same memo each time. Unlike <a href="#demo">Payment Replay</a>, this test keeps the last nine payments fixed.',
  limits:
    "The invoices and payment history are synthetic. Three witnesses used distinct keys on one machine under a single operator. The trial demonstrates a policy check without establishing independent oversight.",
  evidence: `<p>One Testnet transaction contained nine payments. The live check compares that batch, the signed profile, invoice signatures, witness votes and settlement events. Each guardian has two witness signatures.</p>
    <p>The median absolute deviation is 0.0002 XLM. A rise must exceed both 25% of the median and 35,000 / 6,745 times that deviation to trigger the high amount rule. Anything above 0.05 XLM also triggers it. A new recipient or total spending above three times the median independently stops payment.</p>
    ${links(
      tx("Nine payments", receipts["nine-history"]),
      tx("Profile approvals", receipts["nine-enroll"]),
      file("History", "history9"),
      file("Invoices", "bills9"),
      file("Witness records", "nine-records"),
      file("Settlements", "archive9"),
      kit,
      '<a href="#eight">Duplicate payments →</a>',
    )}`,
  async archive(read) {
    const [records, h, bills, archive] = await snapshot(
      read,
      ["nine-records", "history9", "bills9", "archive9"],
      "058bbc46ca146097f0a23f78cdc85640c27379de132c81596b7416529247f536",
    );
    verifyHistory(
      net,
      { recipient: h.to, samples: h.entries.map(BigInt), ledger: h.ledger, transaction: bytes(h.hash) },
      h,
    );
    const rows = await Promise.all(
      archive.rows.map(async (s, id) => {
        const { amount, to } = bills[id];
        await reconcile(
          nine,
          bills[id],
          {
            to,
            amount: BigInt(amount),
            until: BigInt(bills[id].until),
            signatures: s.signatures.map(bytes),
          },
          net.asset,
          records[id][0][0].record.checks.ref,
        );
        settlement(s, id, nine.vault, bills[id], !id);
        return {
          ...s,
          id,
          amount,
          to,
          paid: !id,
          votes: await archivedVotes(nine, records[id], amount, !!id),
        };
      }),
    );
    return { rows, h };
  },
  async live(read) {
    const [bills, h, records] = await Promise.all(["bills9", "history9", "nine-records"].map(read));
    const rows = await Promise.all(
      [0, 1, 2].map((id) => audit9(net, nine, bills[id], h, id, receipts, records[id])),
    );
    if (
      new Set(rows.map((r) => r.ref)).size !== 3 ||
      new Set(rows.map((r) => r.mandate)).size !== 1 ||
      rows.some(
        (r, i) =>
          r.paid !== (i === 0) ||
          r.risk.high !== (i === 1) ||
          r.risk.changed !== (i === 2) ||
          r.risk.budget ||
          r.amount !== ["100000", "185000", "100000"][i] ||
          r.risk.median !== "100000" ||
          r.risk.mad !== "2000" ||
          r.votes.length !== 3 ||
          r.votes.some((v) => v.llm.length !== 2 || v.llm.some((x) => x !== "ALLOW")),
      )
    )
      dataError();
    return { rows, h, message: "6 accounting signatures, 9 votes and 18 witness signatures matched." };
  },
  render(panel, { rows, h }) {
    const names = ["Usual payment", "85% increase", "New recipient"];
    const median = [...h.entries].sort((a, b) => a - b)[4];
    const limit = BigInt(median) * 5n / 4n;
    const top = Math.max(...h.entries, ...rows.map(r => Number(r.amount)));
    const pct = n => (100 * Number(n)) / top;
    panel.innerHTML = `
      <div class="arc-scenarios" role="group" aria-label="Choose a request">
        ${names.map(name => `<button type="button">${name}</button>`).join("")}
      </div>
      <div class="arc-observation" aria-live="polite"></div>
      <figure class="arc-plot">
        <figcaption>Median ${xlm(median, 4)} <span>25% limit ${xlm(limit, 4)}</span></figcaption>
        <div class="arc-bars">
          ${h.entries.map((value, i) => `<i title="Payment ${i+1} · ${xlm(value, 4)}"></i>`).join("")}
          <i class="arc-request"></i>
        </div>
        <div class="arc-caption"><span>9 past payments</span><span>Request</span></div>
      </figure>
      <div class="arc-record"></div>
      <div class="arc-test">
      <h3>Try a different amount</h3>
      <p>Local simulation with no prior spending. The recorded request stays unchanged.</p>
      <div class="arc-controls">
        <div class="arc-range">
          <label for="arc-amount">Amount <b></b></label>
          <input id="arc-amount" type="range" min="50000" max="350000" value="${limit}" step="1">
          <div class="arc-scale"><span>0.005 XLM</span><span>0.035 XLM</span></div>
          <div class="arc-precision" role="group" aria-label="Adjust the local amount">
            <button type="button" data-adjust="limit">At limit</button>
            <button type="button" data-adjust="-1">−1 stroop</button>
            <button type="button" data-adjust="1">+1 stroop</button>
          </div>
        </div>
        <label class="arc-switch"><input type="checkbox" id="arc-recipient"> New recipient</label>
        <output for="arc-amount arc-recipient"></output>
      </div><p>One stroop (0.0000001 XLM) above ${xlm(limit, 7)} triggers a hold.</p>
    </div>`;
    const scenarios = [...panel.querySelectorAll(".arc-scenarios button")];
    const plot = panel.querySelector(".arc-bars");
    plot.style.setProperty("--median", pct(median) + "%");
    plot.style.setProperty("--limit", pct(limit) + "%");
    h.entries.forEach((value, i) => plot.children[i].style.setProperty("height", pct(value) + "%"));
    const bar = plot.querySelector(".arc-request");
    function select(id) {
      const r = rows[id];
      scenarios.forEach((el, i) => el.setAttribute("aria-pressed", i === id));
      bar.style.setProperty("height", pct(r.amount) + "%");
      bar.dataset.tone = r.paid ? "good" : "hold";
      bar.title = "Request · " + xlm(r.amount, 4);
      panel.querySelector(".arc-observation").innerHTML = `
        <div><strong>${xlm(r.amount, 4)}</strong>${result(r.paid, r.paid ? "Paid" : "Held")}</div>
        <p>${["Amount and recipient match the profile.", "85% above the median, exceeding both price checks.", "The amount matches the median, but the recipient changed."][id]}</p>
        ${fact(id === 2 ? "New recipient" : "Known recipient", short(r.to))}`;
      panel.querySelector(".arc-record").innerHTML = detail("Payments and votes",
        fact("Past amounts in XLM", h.entries.map(n => xlm(n, 4).split(" ")[0]).join(" · ")) +
        fact("Profile address", escape(h.to)) + fact("Requested address", escape(r.to)) +
        fact("Invoice signatures", "2 / 2") + votes(9, r) +
        "<p>Risk is the linear model score. The separate history rules can still block a payment.</p>" +
        links(tx(ledger(r.ledger), r.hash)));
    }
    scenarios.forEach((el, i) => el.onclick = () => select(i));
    select(0);
    const plan = { samples: h.entries.map(BigInt), recipient: h.to };
    const input = panel.querySelector("#arc-amount");
    const change = panel.querySelector("#arc-recipient");
    const controls = panel.querySelectorAll(".arc-precision button");
    const update = () => {
      const val = BigInt(input.value);
      const risk = behavior(plan, change.checked ? "new" : h.to, val, 0n);
      const causes = [
        risk.changed && "new recipient",
        risk.high && "high amount",
        risk.budget && "over budget",
      ].filter(Boolean);
      for (const button of controls) {
        const step = button.dataset.adjust;
        button.disabled = (step === "-1" && input.value === input.min) ||
          (step === "1" && input.value === input.max);
      }
      input.setAttribute("aria-valuetext", xlm(val, 7));
      panel.querySelector("label[for=arc-amount] b").textContent = xlm(val, 7);
      panel.querySelector("output").innerHTML = result(
        !causes.length,
        causes.length ? "Hold · " + causes.join(", ") : "Within profile limits",
      );
    };
    for (const button of controls) {
      button.onclick = () => {
        const step = button.dataset.adjust;
        if (step === "limit") input.value = String(limit);
        else input.stepUp(Number(step));
        update();
      };
    }
    input.oninput = change.oninput = update;
    update();
  },
};

function examLinks({ builds, authors, ballot }) {
  return (
    links(
      tx("Model binding", trial.bind.hash),
      tx("Certificate", trial.cert.hash),
      tx("Admission", receipts["admit-" + trial.account]),
      tx("Vote", ballot.vote.hash),
      file("Vote data", "linear-vote"),
    ) +
    detail(
      "Contracts and exam transactions",
      links(
        ...builds.map((b, i) =>
          contract(["Vault", "Pool", "Verifier"][i] + " · " + short(b.hash), b.address),
        ),
      ) +
        [3, 4]
          .map(
            (i) =>
              tag("Round " + i) +
              links(
                ...[0, 1].flatMap((j) => [
                  tx("Source " + "AB"[j] + " · " + short(authors[j]), trial["publish" + i + j].hash),
                  tx("Reveal " + "AB"[j], trial["reveal" + i + j].hash),
                ]),
                tx("Answers", trial["seal" + i].hash),
                tx("Answer key", receipts["key" + i]),
                tx("Score", trial["open" + i].hash),
              ),
          )
          .join(""),
    )
  );
}
function practiceForm(panel, rounds) {
  const form = panel.querySelector("form");
  const output = form.querySelector("output");
  form.oninput = () => {
    output.textContent = "";
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    try {
      const scores = practice(JSON.parse(form.elements.weights.value), rounds);
      const total = scores.reduce((n, r) => n + r.risk + r.safe, 0);
      output.textContent =
        total +
        " / 40 correct. " +
        (scores.every((r) => r.pass) ? "Both rounds passed. " : "At least one group fell short. ") +
        scores.map((r) => `Round ${r.id} · ${r.risk}/10 risky, ${r.safe}/10 safe.`).join(" ");
    } catch {
      output.textContent =
        "Enter six integers in brackets, e.g. [1,1,1,1,0,1]. Weights must be 0–255 and the threshold 1–255.";
    }
  };
}
function matrix(panel, { rounds, weights }) {
  const input = panel.querySelector("#arc-weight");
  const grid = panel.querySelector(".arc-matrix");
  const explain = panel.querySelector(".arc-case");
  const cells = [...grid.querySelectorAll("button")];
  const filter = panel.querySelector("#arc-group");
  const originals = rounds.flatMap(r => replay(weights, r.rows));
  let selected = Math.max(0, originals.findIndex(x => x.amount > x.remaining));
  let items;
  const decision = stop => stop ? "STOP" : "ALLOW";
  function select(index) {
    cells[selected].tabIndex = -1;
    selected = index;
    cells[index].tabIndex = 0;
    const item = items[index];
    const r = rounds[Math.floor(index / 20)];
    const j = index % 20;
    const original = !!(r.mask & (1 << j));
    const over = item.amount > item.remaining;
    const points = over ? Number(input.value) : 0;
    explain.innerHTML = `
      <h3>Round ${r.id} · Source ${j < 10 ? "A" : "B"} · Case ${j+1}</h3>
      ${fact("Original", decision(original) + " · " + originals[index].score + " pts")}
      ${fact("Recalculated", decision(item.stop) + " · " + item.score + " pts")}
      ${fact("STOP threshold", "≥ " + weights[5] + " pts")}
      <p>Amount ${item.amount} ${over ? "exceeds" : "is within"} the remaining limit of ${item.remaining}. The over-limit signal contributes ${points} points.</p>
      ${fact("Other signals + limit", (item.score - points) + " + " + points + " = " + item.score)}`;
  }
  function render() {
    const w = [...weights];
    w[0] = Number(input.value);
    panel.querySelector("label[for=arc-weight] b").textContent = w[0];
    items = rounds.flatMap(r => replay(w, r.rows));
    let changed = 0;
    items.forEach((item, i) => {
      const r = rounds[Math.floor(i / 20)];
      const j = i % 20;
      const cell = cells[i];
      const diff = item.stop !== !!(r.mask & (1 << j));
      if (diff) changed++;
      cell.dataset.diff = diff;
      cell.dataset.stop = item.stop;
      cell.title = `Round ${r.id} · Source ${j < 10 ? "A" : "B"} · Case ${j+1} · ${decision(item.stop)} · Score ${item.score} · ${diff ? "Changed" : "Match"}`;
      cell.setAttribute("aria-label", cell.title);
    });
    select(selected);
    panel.querySelector(".arc-count").textContent = 40 - changed + " / 40 match";
    panel.querySelector(".arc-delta").textContent = changed + " changed";
  }
  filter.onchange = () => {
    [...grid.children].forEach((el, i) => el.hidden = filter.value !== "all" && Number(filter.value) !== i);
    if (cells[selected].parentElement.hidden) select(Number(filter.value) * 10);
  };
  cells.forEach((cell, index) => {
    cell.tabIndex = -1;
    cell.onfocus = cell.onclick = () => select(index);
    cell.onkeydown = e => {
      const cols = cells[index - index % 10 + 5].offsetTop === cells[index - index % 10].offsetTop ? 10 : 5;
      const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
      if (!step) return;
      e.preventDefault();
      cells[index + step]?.focus();
    };
  });
  input.oninput = render;
  panel.querySelector(".arc-reset").onclick = () => {
    input.value = weights[0];
    render();
  };
  render();
}

const exams = {
  title: "Can we reproduce all 40 decisions?",
  intro: "A match reproduces a recorded vote on a synthetic case. It does not predict accuracy on new payments.",
  limits:
    "Each source supplied five risky and five safe cases per round. The same operator controlled both accounts. The certificate covers a public linear model. It cannot establish that an external language model ran or that the synthetic labels reflect real risk.",
  evidence: `<p>The live check rebuilds both source commitments, checks the answer keys and model weights, then compares all 40 decisions with the certificate. It also checks three contract builds and the evidence behind a single vault vote.</p>${links(file("Exam archive", "audit-v6"), file("Trial records", "trial"), openPractice)}`,
  async archive(read) {
    const a = await auditSnapshot(read);
    return {
      ...a,
      rounds: a.rounds.map((r) => ({ ...r, rows: bytes(r.rows) })),
      authors: [trial.publish30.author, trial.publish31.author],
    };
  },
  async live(read) {
    const [proof, builds, ballot] = await Promise.all([
      verifyExams(net, 3, trial.account),
      verifyBytecode(net),
      read("linear-vote"),
    ]);
    const vote = await verifyLimitVote(net, trial.account, proof.model, 4, ballot.evidence);
    return {
      ...proof,
      builds,
      ballot,
      vote,
      message: ledger(proof.ledger) + " · The certificate matches both exams and the vault vote.",
    };
  },
  render(panel, data) {
    const { rounds, weights, vote, model } = data;
    const correct = rounds.reduce((n, r) => n + r.correct, 0);
    const groups = rounds.flatMap(r => ["A", "B"].map(source => [r.id, source]));
    panel.innerHTML = `
      <div class="arc-title arc-tally" role="status"><strong class="arc-count"></strong><span class="arc-delta"></span></div>
      <div class="arc-exam">
        <div>
          <div class="arc-title">
            <div class="arc-legend"><span>STOP</span><span>ALLOW</span><span>Changed</span></div>
            <select id="arc-group" aria-label="Filter cases by round and source">
              <option value="all">All rounds</option>
              ${groups.map(([id, source], i) => `<option value="${i}">Round ${id} · ${source}</option>`).join("")}
            </select>
          </div>
          <div class="arc-matrix" role="group" aria-label="Round and source. Use the arrow keys to inspect cases.">
            ${groups.map(([id, source]) => `<div><span>${id}${source}</span>${'<button type="button"></button>'.repeat(10)}</div>`).join("")}
          </div>
          <div class="arc-controls">
            <div class="arc-range">
              <label for="arc-weight">Over-limit weight <b></b></label>
              <input type="range" id="arc-weight" min="0" max="6" value="${weights[0]}" step="1">
            </div>
            <button type="button" class="arc-reset">Reset weight</button>
          </div>
        </div>
        <div class="arc-case" aria-live="polite"></div>
      </div>
      <p class="arc-note">Select a case to inspect its score. Changing the weight recalculates all 40 cases locally, including hidden groups. Original weight ${weights[0]}.</p>` +
      detail("From model to vote", `
      ${fact("Fixed model", short(model))}
      ${fact("Exam score", correct + " / 40 correct")}
      ${fact("Guardian " + (vote.seat + 1), xlm(vote.amount) + " · STOP")}
      ${fact("Score / threshold", vote.score + " / " + vote.threshold)}
      <p>Five weights and a threshold were fixed before the exams. The model passed both rounds and the guardian was admitted. Request 4 used only the amount. One vote alone cannot stop payment.</p>
      ${examLinks(data)}`
      ) +
      detail(
        "Test your own model on these cases",
        `
        <p>Enter five weights in order. The signals are an exceeded limit, fewer than two approvals, at least 80% outflow to a recipient under seven days old, a repeat, and at least 95% outflow. The sixth number is the threshold. A score at or above it triggers STOP.</p>
        <form>
          <label for="arc-custom">Five weights and a threshold</label>
          <div class="arc-controls">
            <input id="arc-custom" type="text" name="weights" value="[1,1,1,1,0,1]" maxlength="80" autocomplete="off" spellcheck="false" required>
            <button type="submit" class="primary">Score locally</button>
          </div>
          <output for="arc-custom"></output>
        </form>
        <p>Aim for at least 9 of 10 in each group, risky and safe, in both rounds. Scoring stays in this browser and issues no certificate.</p>`,
      );
    matrix(panel, data);
    practiceForm(panel, rounds);
  },
};

const claimNames = {
  Ineligible: "Ineligible",
  Review: "In review",
  Notice: "Objection period",
  Dispute: "Disputed",
  Denied: "Denied",
  Final: "Final",
  AwaitingReview: "Awaiting review",
  MissingReports: "Missing reports",
};
const hasDeadline = c => ["Notice", "Dispute", "Review"].includes(c.status) && c.until > 0;
function claimName(c) {
  if (hasDeadline(c) && c.observedAt >= c.until) return "Awaiting closure";
  if (hasDeadline(c) && Date.now() >= c.until * 1000) return "Deadline passed · recheck status";
  return claimNames[c.status] ?? "Pending";
}
const date = (seconds) =>
  new Date(seconds * 1000).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }) + " UTC";

function rewardComparison(cases) {
  const line = (title, value) =>
    `<tr><th scope="row">${title}</th>${cases.map(c => `<td>${value(c)}</td>`).join("")}</tr>`;
  const amount = n => xlm(n).replace(" XLM", "");
  return `<table class="arc-ledger">
    <thead><tr><th>Testnet XLM</th><th>Over limit</th><th>Duplicate</th></tr></thead>
    <tbody>
    ${line("Requested", c => amount(c.amount))}
    ${line("Potential outflow", c => amount(c.reports[0].reference))}
    ${line("Actual outflow", c => amount(c.reports[0].held))}
    ${line("Avoided loss", c => c.loss !== null ? amount(c.loss) : c.status === "Ineligible" ? "0" : "Pending")}
    </tbody></table>
    <p class="arc-note">The over-limit hold earned no reward. The 0.05 XLM policy limit already blocked it. Only the duplicate would have gone through without the guardians.</p>`;
}
function rewardRecords(c) {
  const prefix = c.id === 2 ? "p5" : "p6";
  return tag((c.id === 2 ? "Over limit" : "Duplicate") + " · " + escape(claimName(c))) +
    links(tx("Attempt", receipts[prefix + "settle"]), tx("Report A", receipts[prefix + "attest0"]),
      tx("Report B", receipts[prefix + "attest1"]), file("Data", prefix + "audit"));
}
const rewards = {
  title: "Which hold prevented a loss?",
  intro: "Three guardians stopped both requests. Potential outflow shows what would have left the vault without their votes.",
  limits:
    "Two replay engines used the same snapshot. The spending limit is a simulated reference policy and the duplicate label was scripted. These are controlled Testnet cases, with a separate pool and an earlier set of guardians.",
  evidence: `<p>Subtract legitimate outflow, offsets and residual loss from the simulated loss, with a floor of zero. The reward is 3% of the remainder, capped at 0.003 XLM per incident and the available balance. Three approvals start a 72-hour objection period. A dispute pauses payment.</p>
    <p>The live check compares both reports, the six guardian notes, contract builds and claim evidence. An award can be reserved before any guardian collects a share.</p>
    ${links(
      contract("Reward contract", net.arenaRewards),
      file("Audit archive", "audit-v6"),
      ...["p5", "p6"].flatMap((prefix, i) =>
        [0, 2, 3].map((seat) => file("0" + (i + 2) + " · Guardian " + (seat + 1), prefix + "note" + seat)),
      ),
      ...[
        ["submit", "Claim"],
        ["judge0", "Approval 1"],
        ["judge1", "Approval 2"],
        ["judge2", "Approval 3"],
        ["close", "Closure"],
      ]
        .filter(([key]) => receipts["p6" + key])
        .map(([key, title]) => tx(title, receipts["p6" + key])),
    )}`,
  archive: auditSnapshot,
  async live(read) {
    await verifyBytecode(net);
    const cases = [];
    for (const id of [2, 3]) {
      const prefix = id === 2 ? "p5" : "p6";
      const [data, audit, ...notes] = await Promise.all([
        premium(net, id),
        read(prefix + "audit"),
        ...[0, 2, 3].map((i) => read(prefix + "note" + i)),
      ]);
      await verifyTraces(net, data, audit, notes);
      const [a, b] = data.reports;
      if (a.reference !== b.reference || a.held !== b.held) dataError();
      cases.push(data);
    }
    return {
      cases,
      message: ledger(cases[1].ledger) + " · Both report pairs and six guardian notes matched.",
    };
  },
  render(panel, { cases, message }) {
    const c = cases[1];
    const calculated = c.loss === null ? null : BigInt(c.loss) * 3n / 100n;
    const expanded = [...panel.querySelectorAll("details")].map(d => d.open);
    const active = document.activeElement;
    const focusIndex = Array.from(panel.querySelectorAll("summary,a")).indexOf(active);
    panel.innerHTML =
      rewardComparison(cases) +
      `<div class="arc-test arc-reward">
        <div>
          <h3>Reward pool</h3>
          <dl class="arc-balances">
            <div><dt>Reserved</dt><dd>${xlm(c.locked)}</dd></div>
            <div><dt>Paid</dt><dd>${xlm(c.paid)}</dd></div>
          </dl>
          <p class="arc-deadline">${escape(claimName(c))}${hasDeadline(c) ? " · Deadline " + date(c.until) : ""}
          ${c.status === "Final" ? c.shares.filter(s => s.paid).length + " of " + c.shares.length + " shares paid." : ""}</p>
          <p class="arc-origin">${message ? "Testnet verified" : "Archived balance"} · ${date(c.observedAt)}</p>
        </div>
        <div>
          <h3>Duplicate reward</h3>
          ${c.award === null ? "<p>No award recorded.</p>" : `
          <div class="arc-equation">${xlm(c.loss)} × 3% = ${xlm(calculated)}</div>
          <p>The award is limited to ${xlm(c.ceiling)} per incident and the pool balance available at allocation.</p>
          ${BigInt(c.award) < calculated ? fact("Capped reward", xlm(c.award)) : ""}`}
          ${fact("Available in pool", xlm(c.free))}
        </div>
      </div>
      <p class="arc-note">${ledger(c.ledger)} · Reserved covers the whole pool. Paid counts only shares collected for the duplicate.</p>` +
      detail(
        "Guardian shares for request 03",
        c.shares.length
          ? c.shares
              .map((s) =>
                fact(
                  "Guardian " + (s.seat + 1) + " · " + explorer(short(s.account), "account/" + s.account),
                  xlm(s.amount) +
                    " · " +
                    (s.paid ? "Paid" : c.status === "Final" ? "Claimable" : escape(claimName(c))),
                ),
              )
              .join("")
          : "<p>No shares have been assigned.</p>",
      ) + detail("Attempts and reports", cases.map(rewardRecords).join(""));
    panel.querySelectorAll("details").forEach((d, i) => d.open = !!expanded[i]);
    if (focusIndex >= 0) panel.querySelectorAll("summary,a")[focusIndex]?.focus({ preventScroll: true });
  },
};

const experiments = new Map([
  ["seven", signed],
  ["eight", duplicate],
  ["nine", history],
  ["verified", exams],
  ["premium", rewards],
]);
const mounted = new Map();
function mount(route, view) {
  const section = document.createElement("section");
  section.className = "arc-view";
  section.setAttribute("aria-labelledby", "arc-title-" + route);
  section.innerHTML = `
    <h2 id="arc-title-${route}">${view.title}</h2>
    <p class="arc-intro">${view.intro}</p>
    <div class="arc-body"></div>
    <div class="arc-check">
      <div class="arc-status" role="status"><strong></strong><span></span></div>
      <button type="button" class="arc-refresh">Check Testnet</button>
    </div>
    <div class="arc-limits">${tag("Scope &amp; limits")}<p>${view.limits}</p></div>
    ${detail(
      view === rewards ? "Calculation, objections and evidence" : "How the check works and source records",
      view.evidence +
        "<p>Archive copies are compared with a bundled file fingerprint. They cannot establish ledger inclusion. Testnet records can expire. All checks are read-only and local experiments send no payments.</p>",
    )}
  `;
  root.append(section);
  const panel = section.querySelector(".arc-body");
  const button = section.querySelector(".arc-refresh");
  const status = section.querySelector(".arc-status");
  function show(tone, title, description) {
    status.dataset.tone = tone;
    status.querySelector("strong").textContent = title;
    status.querySelector("span").textContent = description;
  }
  async function check() {
    button.disabled = true;
    button.textContent = "Checking…";
    panel.replaceChildren();
    show("loading", "Stellar Testnet", "Reading evidence…");
    // Both checks use the same files. A retry always reads fresh copies.
    const files = new Map();
    const read = (id) => {
      if (!files.has(id)) files.set(id, fetchFile(id));
      return files.get(id);
    };
    let archived;
    try {
      const saved = await view.archive(read);
      view.render(panel, saved);
      archived = saved;
      show("loading", "Archived copy", "Checking the records against Stellar Testnet…");
    } catch {
      panel.replaceChildren();
      show("loading", "Archive unavailable", "Checking Stellar Testnet directly…");
    }
    try {
      const live = await view.live(read);
      // Keep local edits and keyboard focus when the same immutable trial is
      // confirmed. Pool balances and claim state can change between ledgers.
      if (!archived || view === rewards) view.render(panel, live);
      else {
        if (view === exams) {
          if (
            archived.model !== live.model ||
            archived.rounds.some(
              (r, i) =>
                r.mask !== live.rounds[i].mask ||
                r.truth !== live.rounds[i].truth ||
                r.rows.some((value, j) => value !== live.rounds[i].rows[j]),
            )
          )
            dataError();
        } else if (
          archived.rows.some((r, i) => {
            const row = live.rows[i];
            return (
              row.paid !== r.paid ||
              (view !== signed && (row.ledger !== r.ledger || row.hash !== r.hash)) ||
              r.votes.length !== row.votes.length ||
              r.votes.some((vote, j) => vote.seat !== row.votes[j].seat || vote.stop !== row.votes[j].stop)
            );
          })
        )
          dataError();
        archived.message = live.message;
      }
      show("good", "Testnet verified", live.message);
      button.textContent = view === rewards ? "Refresh pool" : "Recheck Testnet";
    } catch {
      show(
        "hold",
        archived ? "Archived copy" : "No result",
        archived
          ? "Testnet check failed. Only the saved trial is shown. Records may have expired or failed to match."
          : "Could not confirm the records or load a matching archive. Check your connection and try again.",
      );
      button.textContent = "Retry Testnet";
    } finally {
      button.disabled = false;
    }
  }
  button.onclick = check;
  check();
  return section;
}
function activate(route) {
  if (!root) return;
  if (route === "premium" && mounted.get(route)?.hidden)
    mounted.get(route).querySelector(".arc-refresh").click();
  if (experiments.has(route) && !mounted.has(route)) mounted.set(route, mount(route, experiments.get(route)));
  for (const [key, section] of mounted) section.hidden = key !== route;
}
window.addEventListener("immune-route", (e) => activate(e.detail));
activate(document.body.dataset.route);
