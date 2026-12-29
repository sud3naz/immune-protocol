// The page reads static evidence. Only an explicit click contacts Horizon.
const unavailable =
  '<p role="alert">Archived data missing or inconsistent. <button data-retry>Retry</button></p>';

async function read(file) {
  const response = await fetch(file, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw Error(file);
  return response.json();
}

function check(condition) {
  if (!condition) throw Error("Inconsistent V13 evidence");
}

function stellar(path, label) {
  return `<a href="https://stellar.expert/explorer/testnet/${path}" target="_blank" rel="noopener">${label} ↗</a>`;
}

function stroops(value) {
  check(/^\d+$/.test(value));
  return BigInt(value).toLocaleString("en-US");
}

function evidence([manifest, trial]) {
  const { vault, orders, tx, runs, contexts } = trial;
  const checks = Object.entries(tx);
  check(
    manifest.network === "Testnet" && manifest.vault === vault && /^C[A-Z2-7]{55}$/.test(vault) &&
    tx.deploy.hash === manifest.deploy && tx.deploy.receipt === vault &&
    tx.upload.hash === manifest.upload && tx.upload.receipt === manifest.wasm &&
    checks.length === 36 && new Set(checks.map(([, t]) => t.hash)).size === 36 &&
    orders.length === 5 && trial.inferenceMode === "real-local-llm" &&
    runs.guardianA.familyName === "Qwen2.5-3B-Instruct" && runs.guardianB.familyName === "Llama-3.2-3B-Instruct" &&
    trial.embedding.file.startsWith("nomic-embed-text-v1.5."),
  );
  for (const [, { hash, ledger }] of checks)
    check(/^[a-f0-9]{64}$/.test(hash) && Number.isSafeInteger(ledger) && ledger > 0);

  const link = (name, label) => stellar("tx/" + tx[name].hash, label);
  const claim = (guardian) => {
    const name = "claim-guardian" + guardian;
    return link(name, stroops(tx[name].receipt));
  };
  const screening = ["A", "B"].map((id) => tx["screening-guardian" + id].receipt);
  const total = screening.reduce((sum, value) => sum + BigInt(value), 0n);
  check(
    contexts[0].period === "2026-11" && contexts[3].period === "2026-12" &&
    orders[0].bill.amount === orders[3].bill.amount && orders[1].risk.high &&
    trial.references[0] === "PAY-NOV-001" &&
    ["guardianA", "guardianB"].every((id) => orders[2].inference[id].verified.related_record === trial.references[0]),
  );
  const details = [
    `November hosting paid under reference <code>PAY-NOV-001</code>.`,
    `The rolling spending limit blocked payment despite 2/2 ALLOW.`,
    `Both guardians cited <code>PAY-NOV-001</code> for the same work in November. The ${link("veto", "veto")} unlocked ${stroops(tx.assess2.receipt)} reserved stroops.`,
    `Same amount as order 0, new billing period. December hosting was due.`,
    `Another November duplicate. Weighted claims paid ${claim("A")} and ${claim("B")} stroops. Their batched screening claims across orders totaled ${stroops(total)} stroops (${link("screening-guardianA", "A")} and ${link("screening-guardianB", "B")}).`,
  ];
  const outcomes = { 1: "PAID", 2: "AI_STOPPED", 7: "POLICY_HELD" };
  const rows = orders.map(({ bill }, id) => {
    check(bill.state === [1, 7, 2, 1, 2][id] && tx["settle" + id].receipt === bill.state &&
      bill.yes === (bill.state === 2 ? 0 : 2) && bill.no === 2 - bill.yes);
    return `<tr><td>${link("settle" + id, "Order " + id)}<br><code>${outcomes[bill.state]}</code></td>
      <td><strong>${stroops(bill.amount)} stroops</strong><br>${details[id]}</td></tr>`;
  });
  return {
    checks,
    address: stellar("contract/" + vault, `<code>${vault}</code>`),
    table: `<table class="orders" aria-label="Archived V13 orders"><thead><tr><th>Settlement</th><th>Amount and outcome</th></tr></thead><tbody>${rows.join("")}</tbody></table>`,
  };
}

async function confirmReceipt([name, { hash, ledger }]) {
  try {
    const response = await fetch("https://horizon-testnet.stellar.org/transactions/" + hash, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return name + " unavailable (HTTP " + response.status + ")";
    const tx = await response.json();
    if (tx.hash !== hash || tx.ledger !== ledger || tx.successful !== true) return name + " mismatch";
    return null;
  } catch {
    return name + " unavailable";
  }
}

function bindVerification(root, checks) {
  const button = root.querySelector("[data-verify13]");
  const status = root.querySelector("[data-status13]");
  button.onclick = async () => {
    button.disabled = true;
    const failures = [];
    // Bound concurrency and report progress on slower connections.
    for (let i = 0; i < checks.length; i += 6) {
      if (!button.isConnected || root.hidden) return;
      status.textContent = `Live Horizon check · ${i}/${checks.length} checked…`;
      const results = await Promise.all(checks.slice(i, i + 6).map(confirmReceipt));
      failures.push(...results.filter(Boolean));
    }
    status.textContent = `Live Horizon · ${checks.length - failures.length}/${checks.length} confirmed at ${new Date().toLocaleTimeString()}. ` +
      (failures.length
        ? failures.join(". ") + ". Network errors or expired Testnet history can prevent confirmation."
        : "All transaction hashes, ledger numbers and success flags match.");
    button.disabled = false;
  };
}

const methods = {
  A: "Payment rules",
  D: "Accounting rules",
  M1a: "Qwen 0.5B · original",
  M1b: "Qwen 0.5B · simplified",
  M2: "D + advances + Nomic (mixed)",
  M3: "scikit-learn ML",
  M4: "Qwen 3B",
  M5: "Llama 3B",
  V13: "Hybrid",
};
const rates = [0.001, 0.005, 0.01, 0.05, 0.1];
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", signDisplay: "exceptZero" });
function usd(value) {
  check(Number.isFinite(value));
  return dollars.format(value);
}

function benchmark([data, contributions]) {
  const { arms, measured } = data;
  check(data.version === 13 && contributions.version === 13 &&
    measured.frozen.test === contributions.frozen.test && measured.frozen.train === contributions.frozen.train);
  const { diagnostic, paired3B, shapley } = contributions;
  const scenarios = rates.map((rate) => {
    const rows = Object.entries(methods).map(([id, name]) => {
      const { n, accuracy, financial } = arms[id];
      check(n === 300 && Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= 1);
      const { buyerNFV, buyerNFV95CI, systemNFV } = financial.find((item) => item.prevalence === rate);
      const [low, high] = buyerNFV95CI;
      return `<tr><td>${id} <small>${name}</small></td><td>${(accuracy * 100).toFixed(2)}%</td>
        <td>${usd(buyerNFV)}<small><span>${usd(low)}</span> to <span>${usd(high)}</span></small></td><td>${usd(systemNFV)}</td></tr>`;
    });
    const shares = shapley.financial.find((item) => item.prevalence === rate).buyerNFV;
    return `<table class="scores" aria-label="Test accuracy and net financial value at ${rate * 100}% residual prevalence">
      <thead><tr><th>Method</th><th>Accuracy</th><th>Buyer NFV<br>95% CI</th><th>System<br>NFV</th></tr></thead>
      <tbody>${rows.join("")}</tbody></table>
      <p><strong>Shapley marginal contribution</strong> · Buyer NFV</p>
      <dl class="shares">${["M2", "M3", "M4", "M5"].map((id) =>
        `<div><dt>${id}</dt><dd>${usd(shares[id])}</dd></div>`).join("")}</dl>`;
  });
  const buttons = rates.map((rate, i) =>
    `<button type="button" data-rate="${i}" aria-pressed="${i === 0}" aria-controls="values13">${rate * 100}%</button>`);
  const { M1a, M1b } = diagnostic.arms;
  const { M4, M5 } = paired3B;
  check([M1a.stops, M1b.stops, diagnostic.n, M4.rejected, M5.rejected, M4.n, M5.n].every(Number.isSafeInteger));
  return {
    scenarios,
    html: `<p>Local models ran on synthetic invoices. Of 540 cases, 240 were for training and development. Accuracy below uses the <strong>300 unseen test cases</strong>.</p>
      <p>Net financial value (NFV) estimates USD per invoice that passes rule set D. Choose how often those invoices would otherwise cause an avoidable loss.</p>
      <div class="gd-langs" role="group" aria-label="Residual loss prevalence">${buttons.join("")}</div>
      <div id="values13" aria-live="polite" aria-atomic="true">${scenarios[0]}</div>
      <p class="gd-note">Each contribution averages the change in buyer value across model combinations. D stays in all 16 combinations. Rounding can affect the sum.</p>
      <p><strong>Qwen 0.5B returned only STOP.</strong> M1a stopped ${M1a.stops}/${diagnostic.n} cases and M1b stopped ${M1b.stops}/${diagnostic.n} with a simpler prompt. Both used D for the remaining invoices.</p>
      <p><strong>3B model rejections.</strong> With the action-first prompt, evidence checks rejected ${M4.rejected}/${M4.n} Qwen outputs and ${M5.rejected}/${M5.n} Llama outputs. Those counted as abstentions. Neither model caught an additional risk on this subset.</p>
      <p><strong>Post-hoc deterministic comparator (P0 disclosure).</strong> A purely deterministic rule set (D + advance reconciliation + matching scope, period and amount, using zero embeddings or ML) reproduced all 300/300 of M2’s frozen test decisions (130 TP, 10 FP, +$7.49 Buyer NFV at 0.1%). This frozen benchmark therefore does not isolate incremental embedding lift; see <code>docs/v13/AI-BENCHMARK.md</code>.</p>
      <details><summary>How to read the estimates</summary>
        <p>A checks payments against history and limits. D adds accounting checks. The hybrid runs D first, then combines embedding similarity, machine learning and selected LLM reviews.</p>
        <p>Buyer NFV subtracts review, delay, screening fees and premiums from avoided loss. System NFV counts resource costs in place of fees and premiums. The scenario assumes every held loss is prevented. Prices and prevalence are hypothetical.</p>
        <p>The buyer’s 95% confidence interval comes from 1,000 resamples grouped by vendor. It applies to this synthetic test with fixed models and routing.</p>
      </details>`,
  };
}

function bindRates(root, scenarios) {
  const buttons = root.querySelectorAll("[data-rate]");
  const values = root.querySelector("#values13");
  for (const button of buttons) {
    button.onclick = () => {
      for (const other of buttons) other.setAttribute("aria-pressed", String(button === other));
      values.innerHTML = scenarios[button.dataset.rate];
    };
  }
}

export async function loadV13() {
  const [trial, results] = await Promise.allSettled([
    Promise.all([read("./thirteen.json"), read("./trial13.json")]).then(evidence),
    Promise.all([read("./benchmark13.json"), read("./contribution13.json")]).then(benchmark),
  ]);
  const archive = trial.value;
  const scores = results.value;
  return {
    bind(root) {
      if (archive) bindVerification(root, archive.checks);
      if (scores) bindRates(root, scores.scenarios);
    },
    sections({ snippet, config, install, kit }) {
      return [
        [
          "live",
          "Live Stellar Testnet verification",
          archive ? `<p>Vault on Stellar Expert<br>${archive.address}</p>
            <p>Check all ${archive.checks.length} transactions against Horizon. This verifies inclusion, ledger numbers and success. The archive supplies the order decisions and operator-reported model runs.</p>
            <button type="button" class="primary" data-verify13>Verify Live on Stellar Testnet</button>
            <p class="gd-note" role="status" data-status13>No live check yet. No wallet required.</p>` : unavailable,
        ],
        [
          "orders",
          "Archived evidence",
          `${archive ? `<p>The trial ran Qwen2.5-3B-Instruct and Llama-3.2-3B-Instruct locally on five synthetic orders. It also measured service similarity with nomic-embed-text-v1.5.</p>
            ${archive.table}` : unavailable}
          <div class="gd-next"><a href="#records/trial13.json">Orders and findings →</a><a href="#records/archive13.json">Transaction XDR →</a><a href="#records/thirteen.json">Vault manifest →</a></div>`,
        ],
        [
          "benchmark",
          "540-case benchmark and net financial value",
          `${scores?.html ?? unavailable}
          <div class="gd-next"><a href="#records/benchmark13.json">Benchmark data →</a><a href="#records/contribution13.json">Shapley data →</a></div>`,
        ],
        [
          "start",
          "V13 playground and MCP",
          `<p><strong>1. Build the kit.</strong> Download the ${kit}, unzip it and open <code>immune-guardian</code> in a terminal with Node.js 24 or later.</p>
          ${snippet(install)}
          <p><strong>2. Run five orders.</strong> This creates fresh accounts with Friendbot and deploys a public Stellar Testnet vault. Without local model files the playground uses a deterministic demo. Check the printed inference mode and copy the vault address.</p>
          ${snippet("node v13/playground.mjs --confirm")}
          <p><strong>3. Connect your AI.</strong> In your MCP client’s local stdio configuration, replace the absolute path and <code>YOUR_VAULT_ADDRESS</code>. Restart the client and call <code>immune_v13_status</code> and <code>immune_v13_orders</code> with <code>{}</code>.</p>
          ${snippet(config("YOUR_VAULT_ADDRESS", "V13"), "V13 MCP configuration", "json")}
          <p>Keep <code>IMMUNE_ALLOW_V13=0</code> for read-only access. Set <code>IMMUNE_ALLOW_V13=1</code> and restart to enable signing and Testnet writes. Each opt-in tool requires explicit confirmation.</p>
          <div class="gd-next"><a href="#mcp/guardian13">Explore all 18 V13 MCP tools →</a></div>`,
        ],
      ];
    },
  };
}
