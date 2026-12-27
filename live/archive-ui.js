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
const split = (...items) =>
  `<div class="arc-grid arc-grid-${items.length}">${items.map((x) => `<article>${x}</article>`).join("")}</div>`;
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

const paymentTitle = (title, paid) =>
  `<div class="arc-title"><h3>${title}</h3>${result(paid, paid ? "Paid" : "Held")}</div>`;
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
  area.innerHTML = `${tag("Local experiment")}<div class="arc-controls">
    <button type="button">${title}</button><p role="status">${prompt}</p></div>`;
  const button = area.querySelector("button");
  const output = area.querySelector("p");
  button.onclick = async () => {
    button.disabled = true;
    output.textContent = "Checking the modified copy…";
    try {
      output.textContent = await action();
    } catch {
      output.textContent = "Could not check this copy. Try again.";
    } finally {
      button.disabled = false;
    }
  };
}

const signed = {
  title: "What did the witnesses sign?",
  intro:
    "Both requests send 0.04 XLM to the same recipient, below the 0.05 XLM limit. Only the invoice memo changes. Two of three witnesses sign each guardian’s decision.",
  limits: `Qwen 2.5 0.5B classified 9 of 12 synthetic memos correctly. It missed 3 of the 6 it should have stopped. The model saw only the memo, so two copies could make the same mistake. ${file("See all 12 examples", "benchmark7")}`,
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
    panel.innerHTML =
      split(
        ...rows.map(
          (r) => `
      ${paymentTitle(r.id ? "Unpaid invoice" : "Already paid", r.paid)}
      <p class="arc-memo">“${escape(r.memo)}”</p>
      ${votes(7, r)}
      ${links(tx("Request", receipts["v7-" + r.id + "-queue"]), tx("Outcome", receipts["v7-" + r.id + "-settle"]))}
    `,
        ),
      ) + '<div class="arc-test"></div>';
    tamper(
      panel,
      "Change STOP to ALLOW",
      "Edit one response on a local copy and check both signatures.",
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
  title: "Can the same invoice be paid twice?",
  intro:
    "Qwen read “Invoice approved and unpaid.” both times. On the second request, guardians found an earlier transfer. The repeat added 5 points, above the stop threshold of 3.",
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
    panel.innerHTML =
      split(
        ...rows.map(
          (r) => `
      ${paymentTitle(r.id ? "Second request" : "First request", r.paid)}
      ${fact("Invoice", escape(entry.invoice) + " · " + xlm(entry.amount))}
      ${fact("Qwen", [...new Set(r.votes.flatMap((v) => v.llm))].join(" / "))}
      ${fact("Earlier payment", r.previous === null ? "None" : ledger(rows[0].ledger))}
      ${votes(8, r)}${fact("Vault outflow", xlm(r.paid ? entry.amount : 0))}
      ${links(tx(ledger(r.ledger), r.hash))}
    `,
        ),
      ) + '<div class="arc-test"></div>';
    tamper(panel, "Add 1 stroop", "Increase the amount by 0.0000001 XLM on a local copy.", async () => {
      const copy = { ...entry, amount: "400001" };
      const modified = await journal(eight.vault, copy);
      const original = await journal(eight.vault, entry);
      if (modified.ref !== original.ref || modified.message.every((x, i) => x === original.message[i]))
        dataError();
      if (!data.message)
        return "Same invoice ID, different signing message. A successful Testnet check unlocks the vault comparison.";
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
  title: "Does this payment fit the pattern?",
  intro:
    "Nine payments to one recipient set a median of 0.0100 XLM. Qwen approved the same memo each time. Guardians and the vault also compared the amount and recipient with that history.",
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
    panel.innerHTML =
      split(
        ...rows.map(
          (r) => `
      ${paymentTitle(names[r.id], r.paid)}
      <div class="arc-value">${xlm(r.amount, 4)}</div>
      ${fact("Recipient", `<span title="${escape(r.to)}">${short(r.to)}</span>`)}
      ${fact("Invoice signatures", "2 / 2")}
      ${links(tx(ledger(r.ledger), r.hash))}
      ${detail("Guardian votes", votes(9, r) + "<p>Risk is the linear model score. The separate history rules can still block a payment.</p>")}
    `,
        ),
      ) +
      `<div class="arc-test">
      ${tag("Local simulation · No prior spending")}
      <div class="arc-controls">
        <div class="arc-range">
          <label for="arc-amount">Amount <b></b></label>
          <input id="arc-amount" type="range" min="50000" max="350000" value="125000" step="1">
          <div class="arc-scale"><span>0.005 XLM</span><span>0.035 XLM</span></div>
        </div>
        <label class="arc-switch"><input type="checkbox" id="arc-recipient"> New recipient</label>
        <output for="arc-amount arc-recipient"></output>
      </div><p>With this history, one stroop above 0.0125 XLM triggers a hold. Use the arrow keys to move one stroop at a time.</p>
    </div>`;
    const plan = { samples: h.entries.map(BigInt), recipient: h.to };
    const input = panel.querySelector("#arc-amount");
    const change = panel.querySelector("#arc-recipient");
    const update = () => {
      const val = BigInt(input.value);
      const risk = behavior(plan, change.checked ? "new" : h.to, val, 0n);
      const causes = [
        risk.changed && "new recipient",
        risk.high && "high amount",
        risk.budget && "over budget",
      ].filter(Boolean);
      input.setAttribute("aria-valuetext", xlm(val, 4));
      panel.querySelector("label b").textContent = xlm(val, 4);
      panel.querySelector("output").innerHTML = result(
        !causes.length,
        causes.length ? "Hold · " + causes.join(", ") : "Within profile limits",
      );
    };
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
  let selected = 0;
  function render() {
    const w = [...weights];
    w[0] = Number(input.value);
    panel.querySelector("label b").textContent = w[0];
    let changed = 0;
    for (const [i, r] of rounds.entries()) {
      replay(w, r.rows).forEach((item, j) => {
        const cell = cells[20 * i + j];
        const diff = item.stop !== !!(r.mask & (1 << j));
        if (diff) changed++;
        const text = `Round ${r.id} · Case ${j + 1} · ${item.stop ? "STOP" : "ALLOW"} · Score ${item.score} · ${diff ? "Changed" : "Match"}`;
        cell.dataset.diff = diff;
        cell.dataset.stop = item.stop;
        cell.title = text;
        cell.setAttribute("aria-label", text);
        cell.textContent = diff ? "×" : "";
      });
    }
    explain.textContent = cells[selected].title;
    panel.querySelector(".arc-count").textContent = 40 - changed + " / 40 match";
    panel.querySelector(".arc-delta").textContent =
      `${changed} changed · Original weight ${weights[0]} · Threshold ${weights[5]}`;
  }
  const cells = [...grid.querySelectorAll("button")];
  cells.forEach((cell, index) => {
    cell.tabIndex = index ? -1 : 0;
    cell.onfocus = cell.onclick = () => {
      cells[selected].tabIndex = -1;
      selected = index;
      cell.tabIndex = 0;
      explain.textContent = cell.title;
    };
    cell.onkeydown = (e) => {
      const columns =
        cells[5].offsetTop !== cells[0].offsetTop ? 5 : cells[10].offsetTop === cells[0].offsetTop ? 20 : 10;
      const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns }[e.key];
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
  title: "Replay 40 guardian decisions",
  intro:
    "Sources A and B each supplied ten cases in round 3 and ten more in round 4. Change a weight to see which votes flip, or score your own model against the published answers.",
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
    const group = (r, source) =>
      `<div data-round="0${r.id}${source}">${'<button type="button"></button>'.repeat(10)}</div>`;
    panel.innerHTML =
      split(
        `
      <div class="arc-title"><h3>Decision replay</h3><b class="arc-count"></b></div>
      <div class="arc-matrix" role="group" aria-label="Compare decisions. Use the arrow keys to inspect cases.">
        <span></span><span>Source A</span><span>Source B</span>
        ${rounds.map((r) => `<b>0${r.id}</b>${group(r, "A")}${group(r, "B")}`).join("")}
      </div>
      <p class="arc-case" aria-live="polite"></p>
      <div class="arc-range">
        <label for="arc-weight">Over-limit weight <b></b></label>
        <input type="range" id="arc-weight" min="0" max="6" value="${weights[0]}" step="1">
        <div class="arc-scale"><span>0</span><span>6</span></div>
      </div>
      <p class="arc-delta" role="status"></p>
      <p>Squares mean STOP, dots mean ALLOW and orange crosses mark changes. Select a case to inspect its score.</p>
      <button type="button" class="arc-reset">Reset weight</button>`,
        `
      <h3>From model to vote</h3>
      ${fact("Fixed model", short(model))}
      ${fact("Exam score", correct + " / 40 correct")}
      ${fact("Guardian " + (vote.seat + 1), xlm(vote.amount) + " · STOP")}
      ${fact("Score / threshold", vote.score + " / " + vote.threshold)}
      <p>Five weights and a threshold were fixed before the exams. The model passed both rounds and the guardian was admitted. Request 4 used only the amount. One vote alone cannot stop payment.</p>
      ${examLinks(data)}`,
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
const overdue = (c) => ["Notice", "Dispute", "Review"].includes(c.status) && c.observedAt >= c.until;
const claimName = (c) => (overdue(c) ? "Awaiting closure" : (claimNames[c.status] ?? "Pending"));
const date = (seconds) =>
  new Date(seconds * 1000).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }) + " UTC";

function rewardCase(data) {
  const limit = data.id === 2;
  const prefix = limit ? "p5" : "p6";
  const report = data.reports[0];
  const extra = [];
  if (data.award !== null)
    extra.push(
      `The net loss avoided was ${xlm(data.loss)}. The 3% reward comes to ${xlm(data.award)} after caps.`,
    );
  if (overdue(data)) extra.push("The deadline passed. Payout requires a final contract decision.");
  else if (["Notice", "Dispute"].includes(data.status))
    extra.push(
      (data.status === "Notice" ? "Objections close" : "Dispute review ends") +
        " on " +
        date(data.until) +
        ".",
    );
  if (data.status === "Final")
    extra.push(`${data.shares.filter((x) => x.paid).length} of ${data.shares.length} shares paid.`);
  return `
    <div class="arc-title"><h3>${limit ? "02 · Over limit" : "03 · Duplicate"}</h3>
      <span class="arc-tag">${escape(claimName(data))}</span></div>
    <div class="arc-flow">
      <div>Without guardians<b>${xlm(report.reference)}</b></div><span aria-hidden="true">→</span>
      <div>Vault outflow<b>${xlm(report.held)}</b></div>
    </div>
    <p>${
      limit
        ? "The 0.08 XLM request exceeded the 0.05 XLM reference limit. The policy would have blocked it anyway."
        : "Both reports projected a 0.04 XLM transfer without intervention."
    } ${extra.join(" ")}</p>
    ${links(
      tx("Attempt", receipts[prefix + "settle"]),
      tx("Report A", receipts[prefix + "attest0"]),
      tx("Report B", receipts[prefix + "attest1"]),
      file("Data", prefix + "audit"),
    )}`;
}
const rewards = {
  title: "Which hold earns a 3% reward?",
  intro:
    "Three guardians voted to stop both requests. To qualify for a reward, they also had to show how much would have left the vault without their votes.",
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
  render(panel, { cases }) {
    const c = cases[1];
    const expanded = panel.querySelector("details")?.open;
    const active = document.activeElement;
    const focusIndex = Array.from(panel.querySelectorAll("summary,a")).indexOf(active);
    panel.innerHTML =
      split(...cases.map(rewardCase)) +
      `<div class="arc-test">
        ${tag("Reward pool · " + ledger(c.ledger) + " · " + date(c.observedAt))}
        <div class="arc-balances">
          <div>Available<b>${xlm(c.free)}</b></div><div>Reserved<b>${xlm(c.locked)}</b></div>
          <div>Paid for 03<b>${xlm(c.paid)}</b></div>
        </div>
      </div>` +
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
      );
    if (expanded) panel.querySelector("details").open = true;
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
    <div class="arc-heading">
      <h2 id="arc-title-${route}">${view.title}</h2>
      <button type="button" class="arc-refresh">Check Testnet</button>
    </div>
    <p class="arc-intro">${view.intro}</p>
    <div class="arc-status" role="status"><strong></strong><span></span></div>
    <div class="arc-body"></div>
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
