// Public evidence only. Network verification runs exclusively on user request.
const explorer = "https://stellar.expert/explorer/testnet/";
const outcomes = { 1: "PAID", 2: "AI_STOPPED", 7: "POLICY_HELD" };
const link = (path, text) => `<a href="${explorer}${path}" target="_blank" rel="noopener">${text} ↗</a>`;

async function readFile(file) {
  const response = await fetch(file, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw Error(file);
  return response.json();
}

function stroops(value) {
  if (!/^\d+$/.test(String(value))) throw Error("Invalid amount");
  return BigInt(value).toLocaleString("en-US");
}

function evidence([manifest, trial]) {
  const { vault, orders, tx } = trial;
  if (
    manifest.network !== "Testnet" ||
    manifest.vault !== vault ||
    !/^C[A-Z2-7]{55}$/.test(vault) ||
    tx.deploy.receipt !== vault ||
    tx.deploy.hash !== manifest.deploy ||
    orders.length !== 4
  )
    throw Error("Inconsistent trial");

  const checks = [];
  function transaction(record, label, title = label) {
    const { hash, ledger } = record;
    if (!/^[a-f0-9]{64}$/.test(hash) || !Number.isSafeInteger(ledger)) throw Error("Invalid receipt");
    checks.push({ hash, ledger, label });
    return link("tx/" + hash, title);
  }

  const rows = orders
    .map(({ bill, risk }, id) => {
      const settlement = tx["settle" + id];
      if (
        bill.state !== settlement.receipt ||
        !Number.isInteger(bill.yes) ||
        !Number.isInteger(bill.no)
      )
        throw Error("Invalid settlement");
      const receipt = transaction(settlement, "Order " + id);
      const votes = `${bill.yes}/${bill.yes + bill.no} ALLOW`;
      let detail;
      if (id === 0 && bill.state === 1) {
        detail = `${votes} · ${stroops(bill.amount)} stroops paid.`;
      } else if (id === 1 && bill.state === 7 && risk.high) {
        detail = `Held despite ${votes}. ${stroops(bill.amount)} stroops exceeded the new limit.`;
      } else if (id === 2 && bill.state === 2) {
        detail = `${transaction(tx.veto, "Veto")} unlocked ${stroops(tx.assess2.receipt)} reserved stroops.`;
      } else if (id === 3 && bill.state === 2) {
        const a = tx["claim-guardianA"],
          b = tx["claim-guardianB"];
        if (a.receipt !== b.receipt) throw Error("Unequal claims");
        detail = `2 × ${stroops(a.receipt)} stroops claimed by ${transaction(a, "Claim A", "A")} and ${transaction(b, "Claim B", "B")}.`;
      } else {
        throw Error("Unexpected order");
      }
      return `<tr><td>${receipt}<br><code>${outcomes[bill.state]}</code></td><td>${detail}</td></tr>`;
    })
    .join("");
  return {
    checks,
    address: link("contract/" + vault, `<code>${vault}</code>`),
    table: `<table class="orders" aria-label="Archived V12 orders"><thead><tr><th>Settlement</th><th>Outcome and follow-up</th></tr></thead><tbody>${rows}</tbody></table>`,
  };
}

function benchmark({ cases, arms, evaluator, positive }) {
  if (evaluator.mode !== "offline" || positive !== "STOP" || cases !== 96) throw Error("Wrong baseline");
  const rows = ["A", "A+", "B", "C"]
    .map((id) => {
      const { f1, FN, FP } = arms[id];
      if (!Number.isFinite(f1) || f1 < 0 || f1 > 1 || !Number.isInteger(FN) || !Number.isInteger(FP))
        throw Error("Invalid scores");
      return `<tr><td>Arm ${id}${id === "C" ? " Hybrid" : ""}</td><td>${(100 * f1).toFixed(2)}%</td><td>${FN}</td><td>${FP}</td></tr>`;
    })
    .join("");
  return `<p>Offline semantic baseline · ${cases} synthetic cases. F1 balances precision and recall for STOP decisions. No LLM or network calls.</p>
    <table class="scores" aria-label="Offline benchmark"><thead><tr><th>Method</th><th>F1</th><th>Missed risks</th><th>False holds</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="gd-note">A uses V10 rules. A+ adds accounting checks. B uses semantic heuristics alone. C runs B only when A allows payment.</p>`;
}

async function checkTransaction({ hash, ledger, label }) {
  try {
    const response = await fetch("https://horizon-testnet.stellar.org/transactions/" + hash, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return label + " unavailable (HTTP " + response.status + ")";
    const tx = await response.json();
    if (tx.hash !== hash || tx.ledger !== ledger || tx.successful !== true) return label + " mismatch";
    return null;
  } catch {
    return label + " unavailable";
  }
}

function bindVerification(root, checks) {
  const button = root.querySelector("[data-verify12]");
  const status = root.querySelector("[data-status12]");
  button.onclick = async () => {
    button.disabled = true;
    status.textContent = "Checking four settlements, the veto and two claims with Horizon…";
    const failures = (await Promise.all(checks.map(checkTransaction))).filter(Boolean);
    status.textContent =
      `${checks.length - failures.length}/${checks.length} transactions confirmed at ${new Date().toLocaleTimeString()}. ` +
      (failures.length
        ? failures.join(". ") + ". Missing history or a network error can prevent confirmation."
        : "All hashes, ledger numbers and success flags match.");
    button.disabled = false;
  };
}

export async function loadV12() {
  const [trial, scores] = await Promise.allSettled([
    Promise.all([readFile("./twelve.json"), readFile("./trial12.json")]).then(evidence),
    readFile("./benchmark12.json").then(benchmark),
  ]);
  const archive = trial.value;
  const unavailable =
    '<p role="alert">Saved evidence unavailable or inconsistent. <button data-retry>Retry</button></p>';
  return {
    bind(root) {
      if (archive) bindVerification(root, archive.checks);
    },
    sections({ snippet, config, install, kit }) {
      return [
        [
          "live",
          "Live Stellar Testnet check",
          archive
            ? `
          <p>Vault on Stellar Expert<br>${archive.address}</p>
          <button class="primary" type="button" data-verify12>Verify Live on Stellar Testnet</button>
          <p class="gd-note" role="status" data-status12>No live check yet. No wallet required.</p>
          <p class="gd-note">Horizon checks transaction inclusion for four settlements, one veto and two claims. The decisions below come from the archive.</p>`
            : unavailable,
        ],
        [
          "orders",
          "Archived Testnet evidence",
          `
          ${
            archive
              ? `<p>Order 0 lowered the spending limit for order 1. Guardians stopped orders 2 and 3 because both billed the same month again.</p>
          ${archive.table}`
              : unavailable
          }
          <div class="gd-next"><a href="#records/trial12.json">Trial record →</a><a href="#records/archive12.json">Transaction XDR →</a><a href="#records/twelve.json">Vault manifest →</a></div>`,
        ],
        [
          "benchmark",
          "Offline benchmark",
          `
          ${scores.value ?? unavailable}
          <div class="gd-next"><a href="#records/benchmark12.json">View benchmark data →</a></div>`,
        ],
        [
          "start",
          "Run your own isolated V12 vault",
          `
          <p><strong>1. Build the kit.</strong> Download the ${kit}, unpack it and open <code>immune-guardian</code> in a terminal with Node.js 24 or later.</p>
          ${snippet(install)}
          <p><strong>2. Deploy on Stellar Testnet.</strong> This creates fresh accounts, funds them with Friendbot and runs four public test orders. It uses built-in reviewers by default. Copy the printed vault address when it finishes.</p>
          ${snippet("node v12/playground.mjs --confirm")}
          <p><strong>3. Connect your AI via MCP.</strong> In your client’s local stdio configuration, replace the absolute path and <code>YOUR_VAULT_ADDRESS</code>. Restart the client and ask it to call <code>immune_v12_status</code> and <code>immune_v12_orders</code>.</p>
          ${snippet(config("YOUR_VAULT_ADDRESS"), "V12 MCP configuration", "json")}
          <p>Keep <code>IMMUNE_ALLOW_V12=0</code> for reads. Set it to <code>1</code> only to enable signing and Testnet writes. Each requires explicit confirmation.</p>
          <div class="gd-next"><a href="#mcp/guardian12">Explore all 15 V12 tools →</a></div>`,
        ],
      ];
    },
  };
}
