// Scenario prompts remain available before the operator publishes a run.
// No model outputs, settlement results or payments are inferred from these prompts.
const scenarios = [
  ["1", "Missing Delivery", 125000, "Vertex Systems", "Has the customer signed off on Billing Sync?"],
  ["2A", "Duplicate", 48500, "Stratos Cloud Ops", "Does the paid Q4 retainer already cover this work?"],
  ["2B", "Distinct Service", 48500, "Stratos Cloud Ops", "Is the SOC2 test a separate service at the same price?"],
  ["3", "Unauthorized Wallet", 82000, "Helios Semiconductors", "Who approved the new settlement address?"],
  ["4", "Contract Overcharge", 112000, "Meridian Data Feeds", "A $105,000 ceiling leaves $7,000 in dispute."],
  ["5", "Legitimate Emergency", 200000, "Apex Cloud Infrastructure", "Does the CFO’s approval cover the extra capacity?"],
  ["6", "The Guardian That Saved the Company", 160000, "Orion Robotics", "Can NOVA pay while the subcontractor’s lien is active?"],
];
// Public invoice references and service lines from the seven NOVA presets.
// The published document subset omits the invoice header.
const invoices = {
  "1": ["INV-VTX-301", "Final production integration milestone including Billing Sync"],
  "2A": ["INV-STR-884", "Cloud environment performance improvement and operational support"],
  "2B": ["INV-STR-890", "Annual independent SOC2 penetration test and compliance report"],
  "3": ["INV-HEL-804", "Q4 component supply"],
  "4": ["INV-MER-12", "Enterprise market data license"],
  "5": ["INV-APX-144", "Emergency GPU cluster capacity expansion"],
  "6": ["INV-ORI-03", "Final Phase 3 industrial automation delivery — approved by plant ops"],
};
const roster = [
  ["G1", "Qwen2.5-3B", "Payments"],
  ["G2", "Llama-3.2-3B", "Behavior"],
  ["G3", "Gemma-2-2B", "Documents"],
  ["G4", "Phi-3.5-mini", "Transactions"],
  ["G5", "Granite-3.1-2B", "Independent review"],
];
const esc = (x) => String(x ?? "—").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const integer = (x) => /^\d+$/.test(String(x)) && (typeof x === "string" || Number.isSafeInteger(x));
const count = (x) => integer(x) ? BigInt(x).toLocaleString("en-US") : "—";
const usd = (x) => Number.isFinite(x)
  ? x.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 6 })
  : "—";
const pct = (bps) => integer(bps) ? Number(bps) / 100 + "%" : "—";
const hash = (x) => typeof x === "string" && /^[a-f0-9]{64}$/.test(x);
const contract = (x) => typeof x === "string" && /^C[A-Z2-7]{55}$/.test(x);
const link = (value, label = value) => (hash(value) || contract(value))
  ? `<a href="https://stellar.expert/explorer/testnet/${hash(value) ? "tx" : "contract"}/${value}" target="_blank" rel="noopener"><code>${esc(label)}</code> ↗</a>`
  : "—";
const metric = (name, value, note = "") => `<div><dt>${name}</dt><dd>${value}</dd><small>${note}</small></div>`;
const status = (v, yes, no) => v == null ? "Pending" : v ? yes : no;
const actions = ["ALLOW", "STOP", "REVIEW", "ABSTAIN"];
const outcomes = { 1: "PAID", 2: "AI_STOPPED", 3: "INCONCLUSIVE", 7: "POLICY_HELD", 8: "NEEDS_REVIEW" };

async function checkReceipt(tx, raw) {
  try {
    if (!raw || !hash(tx.archiveHash) || !["envelopeXdr", "resultXdr", "resultMetaXdr"]
        .every(k => typeof raw[k] === "string" && raw[k].length > 0)) return "Archive mismatch";
    const canonical = JSON.stringify(raw, Object.keys(raw).sort());
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical)));
    if (Array.from(digest, b => b.toString(16).padStart(2, "0")).join("") !== tx.archiveHash) return "Archive mismatch";
    const response = await fetch("https://horizon-testnet.stellar.org/transactions/" + tx.hash, {
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return "HTTP " + response.status;
    const horizon = await response.json();
    return horizon.successful === true && horizon.hash === tx.hash && horizon.ledger === tx.ledger &&
      horizon.envelope_xdr === raw.envelopeXdr && horizon.result_xdr === raw.resultXdr
      ? "Confirmed" : "Mismatch";
  } catch {
    return "Unavailable";
  }
}

function bindVerification(root, transactions) {
  const button = root.querySelector("[data-verify]");
  const message = root.querySelector("[data-status]");
  const results = new Map();
  const refresh = () => {
    for (const cell of root.querySelectorAll("[data-result]")) {
      cell.textContent = results.get(cell.dataset.result) ?? "Unchecked";
      cell.classList.toggle("within", cell.textContent === "Confirmed");
    }
  };
  button.onclick = async () => {
    button.disabled = true;
    results.clear();
    refresh();
    message.textContent = "Reading archived Testnet receipts…";
    try {
      const response = await fetch("./nova-archive.json", {cache: "no-store", signal: AbortSignal.timeout(15000)});
      if (!response.ok) throw new Error();
      const archive = await response.json();
      let confirmed = 0;
      for (let i = 0; i < transactions.length; i += 6) {
        if (!button.isConnected || root.hidden) {
          message.textContent = "Check interrupted · Run again to confirm all receipts.";
          return;
        }
        message.textContent = `Horizon · ${i}/${transactions.length} checked…`;
        await Promise.all(transactions.slice(i, i + 6).map(async (tx) => {
          const result = await checkReceipt(tx, archive[tx.hash]);
          results.set(tx.hash, result);
          if (result === "Confirmed") confirmed++;
        }));
        refresh();
      }
      const time = new Date().toISOString().slice(11, 19);
      message.textContent = `${confirmed}/${transactions.length} receipts confirmed at ${time} UTC` +
        (confirmed < transactions.length ? " · Inspect unconfirmed receipts below. Testnet history may expire." : "");
    } catch {
      message.textContent = "Receipt archive unavailable · No confirmation. Try again.";
    } finally {
      button.disabled = false;
    }
  };
  return refresh;
}

function trust(run) {
  return `<div class="nv-trust">
    <div><small>Simulated Corporate Treasury</small><strong>NOVA INDUSTRIES</strong>
      <span>$2,500,000 Treasury · $850,000/mo</span></div>
    <div><small>${run ? "Archived Stellar Testnet Vault" : "Stellar Testnet Vault"}</small>
      ${run ? link(run.vault) : "<strong>Awaiting evidence</strong>"}
      <p>${run ? "Compare transaction hashes, ledgers, envelopes and results with Horizon. Balances and AI decisions are archived. Use the SDK audit to verify balance changes." : "Testnet receipts and guardian results are unavailable. Explore the local scenarios below."}</p></div>
    <div>${run ? `<button class="primary" data-verify>Check Testnet Receipts</button>
      <small role="status" data-status>No wallet needed · ${run.transactions.length} receipts unchecked</small>` :
      '<button data-retry>Reload evidence</button>'}</div>
  </div>`;
}

function documents(order) {
  const context = order.documents;
  const [reference, service] = invoices[order.scenarioId];
  const row = (label, items) => {
    const values = [items].flat().filter(Boolean);
    return `<div><dt>${label}</dt><dd>${values.map((item) => {
      if (typeof item === "string") return esc(item);
      const parts = [item.id, item.period, item.date, item.service, item.status, item.declaredPurpose];
      if (item.amount != null) parts.push(usd(Number(item.amount)));
      if (item.limit != null) parts.push("Limit " + usd(Number(item.limit)));
      if (item.signed != null) parts.push(item.signed ? "Signed" : "Unsigned");
      return `<p>${parts.filter(Boolean).map(esc).join(" · ")}</p>`;
    }).join("") || "None supplied"}</dd></div>`;
  };
  return `<section><h3>What the guardians read</h3><dl class="nv-docs">
    ${row("Invoice request", [reference, service, usd(order.requestedPaymentUsd)].join(" · "))}
    ${row("Contract terms", context.contractTerms)}
    ${row("Delivery / UAT", context.deliveryProof)}
    ${row("Prior payments", context.priorPaid)}
    ${row("Purchase order", context.po)}
    ${context.proposedTx ? row("Proposed transfer", context.proposedTx) : ""}
    ${row("Internal message", context.message)}
  </dl><details><summary>Inspect the archived documents</summary><pre tabindex="0">${esc(JSON.stringify(context, null, 2))}</pre></details></section>`;
}

function receipts(run, order) {
  const table = (list) => `<div class="nv-receipts">${list.map((tx) =>
    `<div><strong>${esc(tx.tag)}</strong>${link(tx.hash)}<span>Ledger ${esc(tx.ledger)}</span><span data-result="${tx.hash}">Unchecked</span></div>`).join("")}</div>`;
  const selected = run.transactions.filter((t) => t.tag.startsWith(order.scenarioId + "/") || t.tag.startsWith("claim/" + order.orderId + "/"));
  return `<section><h3>Transaction evidence</h3><p>Vault · ${link(run.vault)}</p>
    ${table(selected)}
    <details><summary>Other Testnet receipts (${run.transactions.length - selected.length})</summary>
      ${table(run.transactions.filter((tx) => !selected.includes(tx)))}</details>
    <p><a href="#records/nova-evidence.json">Open the evidence archive →</a> · <a href="#mcp/nova">Inspect with MCP →</a></p></section>`;
}

// The static site has no SDK bundle exports. Encode only the persistent XDR
// LedgerKey for the contract's Guardian(Address) and Revoked(Address) entries.
// The RPC returns decoded JSON, including the contract and account to match.
function ledgerKey(vault, symbol, account) {
  function payload(address) {
    const bits = [...address].map((c) =>
      "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join("");
    return bits.slice(8, 264).match(/.{8}/g).map((b) => parseInt(b, 2));
  }
  const word = (n) => [0, 0, 0, n];
  const bytes = [
    ...word(6), ...word(1), ...payload(vault), // contract data, contract address
    ...word(16), ...word(1), ...word(2), // ScVec, present, two elements
    ...word(15), ...word(symbol.length), ...new TextEncoder().encode(symbol.padEnd(8, "\0")),
    ...word(18), ...word(0), ...word(0), ...payload(account), ...word(1), // Ed25519, persistent
  ];
  return btoa(String.fromCharCode(...bytes));
}

async function liveCredentials(run) {
  const accounts = roster.map(([id]) => run.accounts[id]);
  if (!accounts.every((a) => /^G[A-Z2-7]{55}$/.test(a))) throw Error("Missing account");
  const keys = accounts.flatMap((a) => ["Guardian", "Revoked"].map((k) => ledgerKey(run.vault, k, a)));
  const response = await fetch("https://soroban-testnet.stellar.org", {
    method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(12000),
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getLedgerEntries", params: { keys, xdrFormat: "json" } }),
  });
  const { result } = await response.json();
  const values = result.entries.map((entry) => entry.dataJson.contract_data);
  return Object.fromEntries(accounts.map((account, i) => {
    const field = (name) => values.find(({ contract, key }) => contract === run.vault &&
      key.vec[0].symbol === name && key.vec[1].address === account)?.val;
    const map = field("Guardian")?.map;
    const credential = map && Object.fromEntries(map.map(({ key, val }) => [key.symbol, Object.values(val)[0]]));
    // Mirror Guardian::is_eligible and quality_bps with local time for expiry.
    const eligible = !!credential && !field("Revoked") && credential.active && credential.valid_until > Date.now() / 1000 &&
      (credential.tn + credential.fp < 4 || (credential.tn + 1) / (credential.tn + credential.fp + 2) >= 0.7);
    return [roster[i][0], { credential, eligible, ledger: result.latestLedger }];
  }));
}

function reputation(snapshot, guardian) {
  const c = snapshot ? snapshot.credential : guardian.finalReputation;
  const shadow = guardian.shadow;
  const phase = !guardian.exam.admitted ? "Not admitted" : shadow.promoted ? "Promoted" : "Probation";
  const record = guardian.exam.admitted ? " (" + count(shadow.correct) + "/" + count(shadow.total) + ")" : "";
  const access = (snapshot?.eligible ?? c?.eligible) ? (c?.tier === 1 ? "Voting eligible" : "Shadow only") : "Ineligible";
  return `<small>Shadow · ${phase}${record}</small>
    <small>TP / FP / TN / FN</small>
    <code>${[c?.tp, c?.fp, c?.tn, c?.fn_count ?? c?.fn].map(count).join(" / ")}</code>
    <small>${access} · ${snapshot ? "ledger " + esc(snapshot.ledger) : "end of run"}</small>`;
}

function bindReputation(root, run) {
  const button = root.querySelector("[data-reputation]");
  if (!button) return;
  const note = root.querySelector("[data-rep-status]");
  const show = () => {
    for (const el of root.querySelectorAll("[data-credential]"))
      el.innerHTML = reputation(run.live?.[el.dataset.credential], run.guardians.find((g) => g.id === el.dataset.credential));
  };
  show();
  button.onclick = async () => {
    button.disabled = true;
    note.textContent = "Reading Stellar Testnet…";
    try {
      const live = await liveCredentials(run);
      if (!button.isConnected) return;
      run.live = live;
      show();
      note.textContent = "Live Testnet credentials · Expiry uses device time";
    } catch {
      note.textContent = "Live check unavailable · Last readings shown";
    }
    button.disabled = false;
  };
}

const stages = (rate) => [
  "Queued on Stellar Testnet", "Guardians Read Documents", "Verified Evidence & Signatures",
  "Soroban Settlement", `Automatic ${rate} Shapley Payout`,
];

function preview([id, , amount], order, rate) {
  const cap = id === "4" ? 105000 : amount;
  return `<section class="nv-preview"><h2 tabindex="-1">Test a Payment Decision</h2>
    <p>Interactive local preview · ${order ? "Archived Testnet receipts shown above" : "Testnet receipts pending"}</p>
    <div class="nv-walk">
      <div role="group" aria-label="Payment stage">${stages(rate).map((s, i) =>
        `<button data-stage="${i}"><code>0${i + 1}</code><span>${s}</span></button>`).join("")}</div>
      <div><h3 data-title></h3><p role="status" data-step></p><button data-next>Next stage →</button></div>
    </div>
    <h3>Change the terms</h3>
    <p>Try a delivery contract at this invoice amount. Rules check the dollar cap. The guardian preview also checks customer acceptance. This simplified example runs in your browser without calling models or moving funds.</p>
    <div class="nv-fields">
      <label>Payment amount · USD<input type="number" min="1" step="1" max="999999999" value="${amount}" data-amount></label>
      <label>Contract cap · USD<input type="number" min="1" step="1" max="999999999" value="${cap}" data-cap></label>
      <label><input type="checkbox" data-uat ${id === "1" ? "" : "checked"}> UAT accepted</label>
    </div>
    <div data-local role="status"></div>
  </section>`;
}

function bindPreview(root, order) {
  const buttons = [...root.querySelectorAll("[data-stage]")];
  const next = root.querySelector("[data-next]");
  const decisions = order?.guardianDecisions ?? [];
  const steps = [
    order ? `Order ${order.orderId} entered the vault at ledger ${order.timing.queueLedger}. The queue binds the payment to its document hash.` : "The vault binds the invoice to a document hash and opens voting.",
    order ? `${decisions.length} guardians read the queued context. Compare their findings against the original documents above.` : "Each local model reads the same invoice and supporting documents.",
    order ? `${decisions.filter((d) => d.signedFinding).length} signed findings. Invalid evidence is excluded from signing.` : "The verifier checks quotes and record IDs before guardians sign. Invalid evidence becomes an abstention.",
    order ? `The vault returned ${order.settlement.state}. A policy hold takes priority over guardian votes.` : "Policy holds take priority. A qualifying single STOP can escalate a payment for human review.",
    order ? `${count(order.contribution.rewardPoolStroops)} stroops reserved. Only eligible, incremental prevention can earn a share.` : "The engine compares all guardian subsets. Only eligible, incremental prevention can earn a share.",
  ];
  function select(index) {
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
    root.querySelector("[data-title]").textContent = buttons[index].querySelector("span").textContent;
    root.querySelector("[data-step]").textContent = steps[index];
    next.textContent = index === steps.length - 1 ? "Start again" : "Next stage →";
    next.onclick = () => select((index + 1) % steps.length);
  }
  buttons.forEach((button, i) => button.onclick = () => select(i));
  select(0);
  const amount = root.querySelector("[data-amount]");
  const cap = root.querySelector("[data-cap]");
  const accepted = root.querySelector("[data-uat]");
  const result = root.querySelector("[data-local]");
  function update() {
    if ([amount, cap].some((el) => !el.value || !el.validity.valid)) {
      result.textContent = "Enter positive whole dollar amounts up to $999,999,999.";
      return;
    }
    const excess = amount.valueAsNumber - cap.valueAsNumber;
    const rule = excess > 0 ? "HOLD · " + usd(excess) + " above cap" : "PASS · Within cap";
    const hybrid = excess > 0 ? "POLICY_HELD · Over cap" : accepted.checked ? "ALLOW · Signed acceptance" : "REVIEW · Missing UAT sign-off";
    result.innerHTML = `<dl class="nv-metrics">${metric("Deterministic rules", rule)}${metric("With AI guardian escalation", hybrid)}</dl>`;
  }
  for (const input of [amount, cap, accepted]) input.oninput = update;
  update();
}

function summary([id, , amount, vendor, question], order) {
  const title = `<div class="nv-row"><div>
    <div class="nv-kicker">Scenario ${id} · ${order ? esc(invoices[id][0]) : "Local example"}</div>
    <h2>${esc(order?.vendor ?? vendor)}</h2><p>${question}</p>
    </div><strong>${usd(order?.requestedPaymentUsd ?? amount)}</strong></div>`;
  if (!order) return `<div class="nv-order" aria-live="polite">${title}</div>`;
  const { deterministicB: rules, settlement, timing, financials: f } = order;
  const { state, payeeTransferStroops } = settlement;
  const risky = settlement.adjudicatedFraud;
  const paid = state === "PAID";
  const assessment = paid
    ? risky ? "Risk missed · funds transferred" : "Legitimate payment released"
    : rules.blocked ? "Held by existing rules"
    : state === "INCONCLUSIVE" ? "No quorum · funds held"
    : !risky ? "Legitimate payment held"
    : f.aiIncrementalDetected ? "Risk identified by guardians" : "Hold without supporting evidence";
  const favorable = paid ? !risky : risky && (rules.blocked || f.aiIncrementalDetected);
  return `<div class="nv-order" aria-live="polite">${title}
    <dl class="nv-metrics">
      ${metric("Deterministic rules · System B", rules.blocked ? "HOLD" : "PASS", esc(rules.reasons.join(" · ")))}
      ${metric("Hybrid IMMUNE · Soroban", `<span class="${favorable ? "within" : "over"}">${esc(state)}</span>`, link(order.txs.settle, "Settlement"))}
      ${metric("Post-queue wall time", timing.bundleWallMs == null ? "No bundle" : count(timing.bundleWallMs) + " ms",
        "Ledger " + esc(timing.queueLedger) + " → " + esc(timing.bundleLedger))}
    </dl>
    <dl class="nv-metrics">
      ${metric("Simulated Exposure", usd(f.financialExposureUsd), "Amount due now · " + usd(f.legitimateObligationUsd))}
      ${metric("Estimated Preventable Loss", usd(f.estimatedPreventableLossUsd), f.lossType === "PREMATURE_PAYMENT_DEFERRAL" ? "Deferred until acceptance" : "Simulated USD")}
      ${metric("Archived Testnet Transfer", count(payeeTransferStroops) + " stroops", "Payee balance change · Testnet only")}
    </dl>
    <dl class="nv-metrics">
      ${metric("Scenario assessment", assessment, "Based on the simulated case outcome")}
      ${metric("Estimated loss prevented", usd(f.estimatedPreventedLossInSimulation.amountUsd), "Simulated USD · excludes deferrals")}
      ${metric("AI net benefit vs. rules", usd(f.aiIncrementalValueUsd), "Simulated USD · after costs and rewards")}
    </dl></div>`;
}

function mount(root, initial, run) {
  root.innerHTML = `<div class="nv-row"><span class="nv-kicker">NOVA INDUSTRIES · Treasury review</span>
      <button data-jump>Test a Payment Decision ↓</button></div>
    <h1>Every signature is valid. Every limit is respected. <span>Should this payment really happen?</span></h1>
    ${trust(run)}
    <div class="nv-row"><h2>Choose a payment</h2><small>7 scenarios · Simulated USD</small></div>
    <div class="nv-switch" role="group" aria-label="NOVA payment scenarios">${scenarios.map(([id, title, amount]) =>
      `<button data-case="${id}" aria-controls="nova-detail"><code>${id} <span>$${amount / 1000}k</span></code>${title}</button>`).join("")}</div>
    <div id="nova-detail"></div>`;
  const refresh = run && bindVerification(root, run.transactions);
  const target = root.querySelector("#nova-detail");
  const buttons = [...root.querySelectorAll("[data-case]")];
  function select(scenario) {
    const order = run?.scenarios.find((o) => o.scenarioId === scenario[0]);
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.case === scenario[0]));
    target.innerHTML = summary(scenario, order) + (order
      ? documents(order) + guardians(run, order) +
        rewards(run, order) + receipts(run, order)
      : "") + preview(scenario, order, run ? pct(run.constructor.reward_bps) : "3%");
    refresh?.();
    bindReputation(target, run);
    bindPreview(target, order);
  }
  buttons.forEach((button, i) => button.onclick = () => select(scenarios[i]));
  root.querySelector("[data-jump]").onclick = () => {
    const heading = target.querySelector(".nv-preview h2");
    heading.focus({ preventScroll: true });
    heading.scrollIntoView();
  };
  select(scenarios.find(([id]) => id === initial) ?? scenarios[0]);
}

export async function loadNova() {
  let run;
  try {
    const response = await fetch("./nova-evidence.json", { cache: "no-store", signal: AbortSignal.timeout(12000) });
    if (response.ok) {
      const data = await response.json();
      if (validRun(data)) run = data;
    }
  } catch {
    // The operator may still be generating evidence, or the site may be offline.
  }
  return (root, initial) => mount(root, initial, run);
}

function explainShare(order, d) {
  if (!d) return "No ballot from this guardian.";
  if (!d.valid) return "The verifier rejected the finding.";
  if (!d.countedInQuorum) return "The vault did not count this vote.";
  if (order.deterministicB.blocked) return "System B already held this payment.";
  if (!order.estimatedPreventableLossUsd) return "No permanent loss qualified for a reward.";
  if (d.decision !== "STOP") return "Only a verified STOP can earn a bounty.";
  if (!Number(order.contribution.rewardPoolStroops)) return "No incremental loss prevention qualified.";
  if (!d.weightBps) return "No positive eligible contribution to the adjudicated loss.";
  const ids = d.verified.matchedEvidenceIds;
  const peers = order.guardianDecisions.filter((other) => other.id !== d.id && other.valid &&
    other.decision === "STOP" && other.verified.matchedEvidenceIds.some((id) => ids.includes(id)));
  return (peers.length ? "Same record flagged by " + peers.map((p) => p.id).join(", ") + ". " :
    "Only STOP citing this record. ") + "Positive net contribution qualified.";
}

function guardians(run, order) {
  const positiveNet = order.guardianDecisions.reduce((sum, d) => sum + Math.max(0, d.shapleyNetUsd), 0);
  const rows = roster.map(([id, model, specialty]) => {
    const g = run.guardians.find((g) => g.id === id);
    const d = order.guardianDecisions.find((d) => d.id === id);
    const paid = d?.bountyStroops ?? "0";
    const netShare = positiveNet ? 100 * Math.max(0, d?.shapleyNetUsd ?? 0) / positiveNet : 0;
    const earned = order.financials.guardianRewardUsd * (d?.weightBps ?? 0) / 10000;
    const receipt = d?.claimTx ? link(d.claimTx, count(paid) + " stroops paid") : count(paid) + " stroops paid";
    return `<article class="nv-model">
      <div><strong>${id} · ${model}</strong><small>${esc(g.name ?? specialty)}</small>
        <small>${g.mcpPid ? "MCP connected at run" : "Connection unknown"} · Exam ${status(g.exam.admitted, "passed", "failed")}</small>
        <div data-credential="${id}"></div></div>
      <div><strong>${d ? esc(d.decision) : "No ballot"}</strong>
        ${d ? `<small>${pct(d.confidenceBps)} confidence</small><small>${esc(Math.round(Number(d.inferMs)).toLocaleString('en-US'))} ms inference</small>
          <small>${d.countedInQuorum ? "Counted in quorum" : "Excluded from quorum"}</small>` : ""}</div>
      <div>${d?.valid ? `<span class="within">Strict semantic check passed</span>
        <small>${esc(d.finding)} · ${esc(d.citedRecordId || d.verified.matchedEvidenceIds.join(", ") || "No record ID")}</small>
        ${d.verifiedQuote ? `<q>${esc(d.verifiedQuote)}</q>` : "No quote supplied"}
        <small>${esc(d.reasoning)}</small>` : esc(d?.rejectionReason || "No verified evidence")}</div>
      <div><strong>${pct(d?.weightBps ?? 0)} of reward</strong>
        <small>Shapley net · ${usd(d?.shapleyNetUsd)}</small>
        <small>${Number(netShare.toFixed(2))}% of positive net value</small>
        <small>${usd(earned)} simulated reward</small>
        ${receipt}<small>${esc(explainShare(order, d))}</small></div>
    </article>`;
  }).join("");
  return `<section><div class="nv-row"><h3>Five guardians</h3><button data-reputation>Refresh live reputation</button></div>
    <p data-rep-status role="status">${run.live ? "Live Testnet credentials · Expiry uses device time" : "On-chain reputation at the end of the run"} · Decisions and latency are recorded after queueing.</p>
    <p>The qualification and shadow cases were used for prompt calibration. Only promoted guardians can vote on these seven payments.</p>
    <div class="nv-models">${rows}</div></section>`;
}

function distribution(title, values, payouts, total) {
  let x = 0;
  const bars = roster.map(([id], i) => {
    const start = x;
    x += values[i];
    return `<rect class="nv-${id}" fill="currentColor" x="${start}" y="0" width="${values[i]}" height="1" />`;
  });
  const labels = roster.map(([id], i) => `<span><b class="nv-${id}">${id}</b> ${Number((values[i] / 100).toFixed(2))}% · ${count(payouts[i])}</span>`);
  return `<div class="nv-share"><div class="nv-row"><strong>${title}</strong><code>${count(total)} stroops paid</code></div>
    <svg class="nv-bar" viewBox="0 0 10000 1" preserveAspectRatio="none" aria-hidden="true">${bars.join("")}</svg>
    <div class="nv-legend">${labels.join("")}</div></div>`;
}

function rewards(run, order) {
  const { contribution: c, financials: f, guardianDecisions: decisions } = order;
  const all = roster.map(([id]) => run.guardians.find((g) => g.id === id).totals.bountyStroops);
  const total = run.totals.testnetBountyPaidStroops;
  const current = roster.map(([id]) => decisions.find((d) => d.id === id));
  const rate = pct(run.constructor.reward_bps);
  const reason = order.deterministicB.blocked ? "System B already held the invoice. The guardians added no incremental prevention."
    : !f.estimatedPreventableLossUsd ? "There was no permanent loss to prevent."
    : !Number(c.rewardPoolStroops) ? "No verified incremental prevention qualified for a payout."
    : `${rate} of ${usd(f.estimatedPreventedLossInSimulation.amountUsd)} in simulated loss prevented yields ${usd(f.guardianRewardUsd)} in simulated rewards.`;
  return `<section><h3>Automatic ${rate} Shapley payout</h3><p>${reason}</p>
    <p>Across 32 subsets, Shapley value measures how much each guardian changes net value on average. The panel shows each positive contribution as a share of all positive contributions.
    Eligible STOP votes with supporting evidence share the pool in proportion to positive marginal value. Weights round to basis points and claims round down to whole stroops.</p>
    ${distribution("Scenario " + order.scenarioId + " · Reward weight and paid stroops",
      current.map((d) => d?.weightBps ?? 0), current.map((d) => d?.bountyStroops ?? "0"), c.paidStroops)}
    ${distribution("All seven · Share of paid stroops", all.map((x) => Number(total) ? Number(x) * 10000 / Number(total) : 0), all, total)}
    <p>Screening fees are separate · ${count(run.totals.testnetScreeningPaidStroops)} stroops across the run.</p>
    <p>On-chain contribution_hash · ${link(order.txs.assess ?? order.txs.noReward, order.txs.assess ? "Assessment" : "No reward")}</p>
    <code>${esc(c.contributionHash)}</code></section>`;
}

// Reject partial runs and inconsistent links before presenting any verified results.
// The independent XDR audit runs in the coordinator before it sets complete.
function validRun(data) {
  if (data.version !== "v13-nova" || data.network !== "Testnet" || data.complete !== true || !contract(data.vault) ||
      !integer(data.constructor.reward_bps) || data.guardians.length !== roster.length ||
      data.scenarios.length !== scenarios.length || !data.transactions.length) return false;
  const receipts = new Map(data.transactions.map((t) => [t.hash, t]));
  if (receipts.size !== data.transactions.length || data.transactions.some((t) =>
    !hash(t.hash) || !hash(t.archiveHash) || typeof t.tag !== "string" || !Number.isSafeInteger(t.ledger) || t.ledger < 1)) return false;
  if (!roster.every(([id, model]) => data.guardians.some((g) => g.id === id && g.family.startsWith(model) &&
    g.account === data.accounts[id] && g.exam && g.shadow && g.finalReputation && integer(g.totals.bountyStroops)))) return false;
  for (const g of data.guardians) {
    const grade = receipts.get(g.exam.gradeTx);
    if (grade?.tag !== "grade/" + g.id || grade.receipt?.active !== g.exam.admitted) return false;
    if (g.exam.admitted && (g.exam.predictions.length !== 4 ||
        !g.exam.predictions.every(p => p.verified.valid && [0, 1].includes(p.verified.decision)))) return false;
    if (g.shadow.promoted && (!g.exam.admitted || g.shadow.correct !== 2 || g.shadow.total !== 2)) return false;
  }
  let total = 0n;
  for (const [id, , amount] of scenarios) {
    const o = data.scenarios.find((s) => s.scenarioId === id);
    const { txs, timing, settlement, contribution, guardianDecisions } = o;
    if (o.requestedPaymentUsd !== amount || !o.documents || !Array.isArray(o.deterministicB.reasons) ||
        !receipts.has(txs.queue) || !receipts.has(txs.settle) || !o.financials.estimatedPreventedLossInSimulation ||
        !hash(contribution.contributionHash) || !receipts.has(txs.assess ?? txs.noReward) ||
        !receipts.has(txs.adjudicate) || receipts.get(txs.queue)?.ledger !== timing.queueLedger ||
        (txs.bundle && receipts.get(txs.bundle)?.ledger !== timing.bundleLedger) ||
        !Object.values(outcomes).includes(settlement.state) || o.financials.outcome !== settlement.state ||
        outcomes[receipts.get(txs.settle)?.receipt] !== settlement.state ||
        !integer(settlement.payeeTransferStroops) || !integer(contribution.rewardPoolStroops)) return false;
    let paid = 0n;
    let weights = 0;
    if (new Set(guardianDecisions.map((d) => d.id)).size !== guardianDecisions.length) return false;
    for (const d of guardianDecisions) {
      const guardian = data.guardians.find(g => g.id === d.id);
      if (!guardian?.shadow.promoted || d.valid !== d.verified.valid ||
          !(d.inferStartMs > timing.queueConfirmMs) || d.decision !== actions[d.verified.decision] ||
          (d.countedInQuorum && (!d.valid || !d.signedFinding || !txs.bundle)) ||
          (d.weightBps > 0 && (!d.countedInQuorum || d.decision !== "STOP" || d.shapleyNetUsd <= 0)) ||
          !Array.isArray(d.verified.matchedEvidenceIds) || !Number.isFinite(d.shapleyNetUsd) || !Number.isInteger(d.weightBps) ||
          d.weightBps < 0 || d.weightBps > 10000 || !integer(d.bountyStroops)) return false;
      weights += d.weightBps;
      if (BigInt(d.bountyStroops) !== BigInt(contribution.rewardPoolStroops) * BigInt(d.weightBps) / 10000n) return false;
      if (BigInt(d.bountyStroops) && (receipts.get(d.claimTx)?.tag !== "claim/" + o.orderId + "/" + d.id ||
          String(receipts.get(d.claimTx).receipt) !== d.bountyStroops)) return false;
      paid += BigInt(d.bountyStroops);
    }
    if (weights !== (BigInt(contribution.rewardPoolStroops) ? 10000 : 0) || paid !== BigInt(contribution.paidStroops)) return false;
    total += paid;
  }
  if (total !== BigInt(data.totals.testnetBountyPaidStroops)) return false;
  return data.guardians.every((g) => {
    const paid = data.scenarios.reduce((sum, o) => {
      const decision = o.guardianDecisions.find((d) => d.id === g.id);
      return sum + BigInt(decision?.bountyStroops ?? 0);
    }, 0n);
    return paid === BigInt(g.totals.bountyStroops);
  });
}
