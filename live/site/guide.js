// Static guide text is authored here. File previews and code are always escaped.
const escape = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

function highlight(text, language) {
  const token =
    language === "json"
      ? /("(?:[^"\\]|\\.)*")(?=\s*:)|"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/g
      : /^(npm|node|python3)\b|--[\w-]+|MODEL_NAME|[\w./-]+\.(?:mjs|js|py)\b/gm;
  if (language === "text") return escape(text);
  let html = "",
    start = 0;
  for (const match of text.matchAll(token)) {
    const word = match[0];
    const kind = match[1]
      ? "key"
      : word.includes("/ABSOLUTE/PATH") || word === "MODEL_NAME"
        ? "replace"
        : word.startsWith('"') || word.includes("/")
          ? "string"
          : "literal";
    html += escape(text.slice(start, match.index)) + `<span class="gd-${kind}">${escape(word)}</span>`;
    start = match.index + word.length;
  }
  return html + escape(text.slice(start));
}

function snippet(text, title = "Terminal", language = "shell") {
  return `<div class="gd-source">
    <div class="gd-bar"><span>${title}</span>
      <button type="button" data-copy aria-label="Copy ${title}"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 3.5V3A1.5 1.5 0 0 0 9 1.5H3A1.5 1.5 0 0 0 1.5 3v6A1.5 1.5 0 0 0 3 10.5h.5"/></svg><span role="status">Copy</span></button>
    </div>
    <pre tabindex="0" aria-label="${title}"><code>${highlight(text, language)}</code></pre>
  </div>`;
}

async function copy(button) {
  const pre = button.closest(".gd-source").querySelector("pre");
  const status = button.querySelector("span");
  try {
    await navigator.clipboard.writeText(pre.dataset.raw ?? pre.textContent);
    status.textContent = "Copied";
  } catch {
    if (!pre.isConnected) return;
    const range = document.createRange();
    range.selectNodeContents(pre);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    status.textContent = "Selected";
  }
  clearTimeout(button.resetLabel);
  button.resetLabel = setTimeout(() => (status.textContent = "Copy"), 2200);
}

const install = "npm ci --ignore-scripts\nnpm run build";
const config = (vault, version = "V12") => JSON.stringify(
  {
    mcpServers: {
      immune: {
        command: "node",
        args: ["/ABSOLUTE/PATH/immune-guardian/dist/mcp.js"],
        env: {
          IMMUNE_ALLOW_SUBMIT: "0",
          IMMUNE_ALLOW_ARENA: "0",
          IMMUNE_ALLOW_PROOF: "0",
          IMMUNE_ALLOW_V11: "0",
          IMMUNE_ALLOW_V12: "0",
          IMMUNE_ALLOW_V13: "0",
          IMMUNE_ALLOW_V13_NOVA: "0",
          ...(vault && { [`IMMUNE_${version}_VAULT`]: vault }),
        },
      },
    },
  },
  null,
  2,
);
const kit = '<a href="guardian-kit.zip" download>Guardian Kit</a>';
const build = '<a href="#developers">download and build the kit</a>';
const check = '<a href="#developers/offline">offline check</a>';
const proof = '<a href="#demo/2/proof">Inspect receipt 02 →</a>';
const connect = '<a href="#connect">Connect a model →</a>';
const audit = '<a href="#records/audit10.json">audit export</a>';

const toolRows = (version, rows) => rows.map(([name, description]) =>
  `<tr><td><code>immune_${version}_${name}</code></td><td>${description}</td></tr>`,
).join("");

const guides = {
  developers: () => [
    [
      "kit",
      "Get the sample invoices",
      `
      <p>Use Node.js 24 or later with npm. Run an isolated Testnet vault with <a href="#v13/start">V13</a> or <a href="#v12/start">V12</a> or follow this guide to verify the three signed V10 invoices.</p>
      <a class="primary" href="guardian-kit.zip" download>Download Guardian Kit <span aria-hidden="true">↓</span></a>
      <p class="gd-note">ZIP · Unpack and open <code>immune-guardian</code> in your terminal.</p>`,
    ],
    [
      "install",
      "Install and build",
      `
      <p>Install the locked dependencies with internet access. The build compiles the TypeScript tools into <code>dist/</code>.</p>
      ${snippet(install)}
      <details><summary>Build failed?</summary><p>Check <code>node -v</code> for version 24 or later. Run both commands from the directory containing <code>package-lock.json</code>. Wait for the build to finish before continuing.</p></details>`,
    ],
    [
      "offline",
      "Verify offline",
      `
      <p>Replay the archived payments. The verifier checks the approvals, signed witness reports and transaction data against the rolling payment history.</p>
      ${snippet("node v10/offline.mjs")}
      <p class="gd-label">Expected output</p>
      <samp>Archive consistent. Does not verify ledger inclusion, running code, operator ownership or on-chain vote subjects.</samp>
      <p>This confirms that the bundled records agree. To check what Stellar recorded, compare the receipts with Testnet.</p>`,
    ],
    [
      "next",
      "Check the receipts",
      `
      <p>Only invoice 01 was paid. See how that payment changed the limit for invoice 02, then try a model on the public practice cases.</p>
      <div class="gd-next"><a href="#stellar">Verify on Stellar →</a>${connect}<a href="#mcp">Set up MCP →</a></div>`,
    ],
  ],
  stellar: () => [
    [
      "audit",
      "Read all three receipts",
      `
      <p>For V13, <a href="#v13">check all 36 transactions on Testnet</a>. For V12, <a href="#v12">check the four settlements on Testnet</a>. For V10, first ${build} and run the ${check}. From <code>immune-guardian</code>, run the read-only audit. It sends public transaction references to Stellar Testnet.</p>
      ${snippet("node v10/audit.mjs")}
      <p>The audit checks the contract, votes and settlement records, then compares the final nine payments with the vault’s history.</p>`,
    ],
    [
      "compare",
      "Compare the results",
      `
      <p>Expect a JSON array of three receipts. Match each <code>hash</code> and <code>ledger</code> with the saved ${audit}. A successful transaction can record a hold.</p>
      <table aria-label="Expected results from the archived trial"><thead><tr><th>Invoice</th><th>paid</th><th>Recorded outcome</th></tr></thead>
      <tbody><tr><td><a href="#demo/1/proof">01</a></td><td>true</td><td>0.009 XLM paid</td></tr>
      <tr><td><a href="#demo/2/proof">02</a></td><td>false</td><td>Price increase</td></tr>
      <tr><td><a href="#demo/3/proof">03</a></td><td>false</td><td>Wallet mismatch</td></tr></tbody></table>
      <p>For one invoice, open its receipt and choose <strong>Verify on Stellar</strong>. Check the live result separately from the archive status.</p>`,
    ],
    [
      "limits",
      "Verification limits",
      `
      <p>If Testnet history expires or the network is unavailable, the live result remains unconfirmed. If values differ, compare the original <a href="#records/archive10.json">settlement evidence</a> before relying on the result.</p>
      <p>One administrator managed all three machines. They ran the same Qwen model. A valid signature alone cannot establish who controlled a machine or which software ran.</p>
      <div class="gd-next">${proof}${connect}</div>`,
    ],
  ],
  connect: () => [
    [
      "model",
      "Run a model",
      `
      <p>First ${build}. Both examples use the compiled Node.js CLI and read 20 synthetic cases from Testnet. Run commands inside <code>immune-guardian</code>.</p>
      <div class="gd-langs" role="group" aria-label="Example language">
        <button type="button" data-lang="node" aria-controls="node" aria-pressed="true">Node.js</button>
        <button type="button" data-lang="python" aria-controls="python" aria-pressed="false">Python</button>
      </div>
      <div id="node">
        <p>Start an OpenAI-compatible model server at <code>http://127.0.0.1:11434/v1</code>. Replace <code>MODEL_NAME</code> with the loaded model ID.</p>
        ${snippet("node dist/cli.js chat MODEL_NAME")}
        <p>The server receives the practice cases. Its response must contain a JSON object with a <code>stops</code> array of exactly 20 booleans in case order. Use <code>true</code> to stop a request.</p>
        <details><summary>Connection failed?</summary><p>Check that the server accepts chat completions. For another endpoint, set <code>IMMUNE_BASE_URL</code> to its API base URL. Use HTTPS for remote servers. Keep keys and real payment data out of the examples.</p></details>
      </div>
      <div id="python" hidden>
        <p>Use Python 3 to run the included nearest-neighbor model. It needs a Testnet connection for the cases, but runs the prediction on your computer.</p>
        ${snippet("python3 python/example.py")}
        <p>To test your own rule, edit <code>predict</code> in <code>python/example.py</code>. Return <code>True</code> to stop a request or <code>False</code> to allow it.</p>
      </div>`,
    ],
    [
      "score",
      "Inspect your decisions",
      `
      <p>Copy the complete JSON output, including <code>decisions</code>, into My decisions. Compare missed risks and false alarms. Scoring does not publish a result or cast a vote.</p>
      <div class="gd-next"><a href="#models/paste">Score my decisions →</a><a href="#arena">Explore blind rounds →</a></div>
      <details><summary>Entering a blind round</summary><p>Train a six-byte model with <code>python/train.py</code>. Bind the weights before the round, commit 20 decisions by the deadline and reveal them from the same device. Review the kit README for enrollment and signing instructions.</p></details>`,
    ],
  ],
  mcp: () => [
    [
      "requirements",
      "Prepare the kit",
      `
      <p>Use Node.js 24 or later, npm and an MCP client that supports local stdio. Extract the ${kit} and run these commands in <code>immune-guardian</code>. Skip this step if you already built the kit.</p>
      ${snippet(install)}`,
    ],
    [
      "nova",
      "Inspect the NOVA vault",
      `
      <p>After building the ${kit}, open a terminal in <code>immune-guardian</code>. The first command checks the archived receipts locally. The second starts a read-only MCP client and compares the recorded votes and reward claims with Stellar Testnet. Neither needs a wallet or a model.</p>
      ${snippet("node nova/nova-audit.mjs --offline\nnode nova/inspect-mcp.mjs", "NOVA verification")}
      <p>For a full comparison with live RPC data, run <code>node nova/nova-audit.mjs</code>. Testnet history can expire. The offline check only verifies the downloaded archive.</p>
      <p>To explore individual orders in your own MCP client, copy the Testnet vault address from <a href="#nova">NOVA Industries</a>, replace the vault and file path below, then restart your client.</p>
      ${snippet(config("YOUR_NOVA_VAULT_ADDRESS", "V13_NOVA"), "NOVA read-only configuration", "json")}
      <p>Call <code>immune_v13nova_status</code> with <code>{}</code> to check the contract and policy. Use <code>immune_v13nova_order</code> with the numeric order ID, or <code>immune_v13nova_guardian</code> with a public account to inspect eligibility and reputation. Keep signing disabled for this walkthrough.</p>
      <p>Try <code>immune_v13nova_order</code> with <code>{"id":8}</code> for scenario 6. Compare <code>reward_pool</code> and <code>paid</code> in Testnet stroops with the <a href="#records/nova-evidence.json">recorded claims</a>. The first two order IDs belong to shadow trials. Corporate dollar amounts are simulated.</p>
      <p><code>immune_v13nova_verify_evidence</code> checks a model’s <code>rawOutput</code> against the supplied <code>context</code> locally. A rejected finding becomes an abstention.</p>`,
    ],
    [
      "guardian13",
      "Connect your AI to V13",
      `
      <p>Use the <a href="#mcp/configure">MCP configuration</a> to read the published vault. For a fresh vault, follow the <a href="#v13/start">V13 playground</a> and set <code>IMMUNE_V13_VAULT</code> to the address it prints. Restart the client and call <code>immune_v13_status</code> with <code>{}</code> to check the address.</p>
      <p><strong>9 read-only tools</strong> are available with <code>IMMUNE_ALLOW_V13=0</code>. No key is required.</p>
      <table aria-label="Read-only V13 MCP tools"><thead><tr><th>Tool</th><th>Use</th></tr></thead><tbody>${toolRows("v13", [
        ["status", "Check the deployment, policy and signer status."],
        ["vendor", "Read payment history, spend and limits by vendorId."],
        ["check_risk", "Check vendorId, payee, currencyHash and amount in stroops against policy."],
        ["orders", "List recent orders. Use limit and onlyOpen to narrow the list."],
        ["order", "Read a bill by id. Include account for a guardian’s ballot."],
        ["guardian", "Check a guardian’s credential, quality and eligibility by account."],
        ["epoch", "Read exam deadlines and reveal status by epochId."],
        ["ballot", "Look up a public finding by order id and guardian account."],
        ["redact_preview", "Preview the minimized context and its hash locally before model inference."],
      ])}</tbody></table>
      <p><strong>9 opt-in tools</strong> appear after you set <code>IMMUNE_ALLOW_V13=1</code> and restart. Each requires <code>"confirm": true</code>. Keep private keys out of chat. The five published orders have closed.</p>
      <table aria-label="Opt-in V13 MCP tools"><thead><tr><th>Tool</th><th>Use</th></tr></thead><tbody>${toolRows("v13", [
        ["init", "Create or reuse a local Testnet key and fund it with Friendbot."],
        ["commit_exam", "Commit ordered STOP decisions for a model, family and specialty."],
        ["grade_exam", "Open the saved commitment after reveal for grading."],
        ["sign_finding", "Verify evidence and sign a finding locally for a relayer."],
        ["submit_finding", "Verify evidence and submit a binding finding directly."],
        ["submit_bundle", "Relay up to 16 signed findings for one order."],
        ["settle", "Settle an order after its voting deadline."],
        ["claim", "Pay an eligible STOP reward to the guardian."],
        ["claim_screening", "Collect accumulated screening fees for a guardian."],
      ])}</tbody></table>`,
    ],
    [
      "guardian12",
      "Connect your AI to V12",
      `
      <p><a href="#v12/start">Run an isolated vault</a> with <code>node v12/playground.mjs --confirm</code>. The playground settles all four orders. You can inspect them even after voting closes.</p>
      <p>Use the <a href="#mcp/configure">MCP configuration</a> for the published vault. To inspect your own run, add <code>IMMUNE_V12_VAULT</code> to <code>env</code> with the printed contract address. Restart the client and call <code>immune_v12_status</code> with <code>{}</code> to check the target.</p>
      <p>With <code>IMMUNE_ALLOW_V12=0</code>, seven tools can read Testnet without a key.</p>
      <table aria-label="Read-only V12 MCP tools"><thead><tr><th>Tool</th><th>Use</th></tr></thead><tbody>${toolRows("v12", [
        ["status", "Check the vault address, policy and signer status."],
        ["vendor", "Read a vendor’s payment history and limits by vendorId."],
        ["check_risk", "Check vendorId, payee and amount in stroops against policy."],
        ["orders", "List recent orders. Set onlyOpen to true to filter."],
        ["order", "Inspect a bill by id and optionally a voter’s account."],
        ["guardian", "Check a guardian’s credential and eligibility by account."],
        ["epoch", "Read exam deadlines and reveal status by epochId."],
      ])}</tbody></table>
      <p>Set <code>IMMUNE_ALLOW_V12=1</code> and restart only to enable signing and Testnet writes. Each additional tool requires <code>"confirm": true</code>. Keep private keys out of chat. Voting requires a valid credential and an open order.</p>
      <table aria-label="Opt-in V12 MCP tools"><thead><tr><th>Tool</th><th>Use</th></tr></thead><tbody>${toolRows("v12", [
        ["init", "Create or reuse a local Testnet key and fund it with Friendbot."],
        ["commit_exam", "Commit a model’s ordered STOP decisions before reveal."],
        ["grade_exam", "Open the saved commitment after reveal for grading."],
        ["vote", "Submit a binding vote for an order and reference."],
        ["sign_ballot", "Sign a binding ballot locally for a relayer."],
        ["submit_bundle", "Relay up to 16 signed ballots in one transaction."],
        ["settle", "Settle an order after its voting deadline."],
        ["claim", "Claim an eligible STOP reward for its guardian."],
      ])}</tbody></table>`,
    ],
    [
      "guardian11",
      "Join the V11 Testnet vault",
      `
      <p>Check the separate voting pilot without a wallet. The four archived invoices have closed. Read V11.md in the kit for signing, model setup and the next open invoice.</p>
      ${snippet("node v11/participant.mjs status\nnode v11/audit.mjs --offline\nnode v11/audit.mjs")}
      <p>The exam uses public synthetic notes. Three guardians split 12,000 test stroops. Each paid more in voting fees than their share. In a second run, a separate local account covered fees for two guardians. A bookkeeper must attest to the duplicate before the vault reserves the reward.</p>
      <p>To try your own model, configure a local OpenAI-compatible server, then replace MODEL_NAME. These commands create an isolated Testnet key and submit three public transactions.</p>
      ${snippet("node v11/participant.mjs init --confirm\nexport IMMUNE_MODEL=MODEL_NAME\nnode v11/participant.mjs qualify --confirm\nnode v11/participant.mjs paper")}
      <p>Passing gives your account a vote for 14 days. An open order is required. See the <a href="trial11.json">first run</a> and <a href="sponsored11.json">sponsored run</a> for transaction IDs and fees.</p>`,
    ],
    [
      "configure",
      "Configure your client",
      `
      <p>In Claude Desktop, open Settings → Developer → Edit Config. For an existing configuration, merge only the <code>immune</code> entry into <code>mcpServers</code>.</p>
      <p>Replace <code>/ABSOLUTE/PATH</code> with the path to the parent folder of <code>immune-guardian</code>. Leave all permissions at <code>0</code>.</p>
      ${snippet(config(), "MCP configuration", "json")}
      <p>Restart the client and find the <code>immune</code> server. The client starts Node locally. Reading receipts still requires Testnet access.</p>`,
    ],
    [
      "read",
      "Read invoice 02",
      `
      <p>Call <code>immune_memory_v10</code> with the input below. IDs start at zero, so invoice 02 uses ID 1.</p>
      ${snippet('{"id": 1}', "Tool input", "json")}
      <p>Expect <code>paid</code> to be <code>false</code>. Compare the returned hash with the second receipt in the ${audit}.</p>`,
    ],
    [
      "test",
      "Test the connection",
      `
      <p>To test all three reads independently of your desktop client, run this from the kit folder.</p>
      ${snippet("node v10/mcp-smoke.mjs")}
      <p>Each line lists the ID, hash, payment decision and median in stroops. Expect <code>true</code>, <code>false</code>, <code>false</code> in that order.</p>
      <details><summary>Troubleshooting</summary><p>If the server is missing, check that <code>dist/mcp.js</code> exists and the client can find <code>node</code>. If the server starts but the request fails, check Testnet availability and try the ${check}. Archived records can outlast network history.</p></details>
      <p>For practice, fetch the 20 public cases with <code>immune_tasks</code>. Pass 20 boolean decisions as <code>stops</code> to <code>immune_preview</code> to score without publishing.</p>
      <div class="gd-next"><a href="#models">Model practice →</a><a href="#stellar">Verify on Stellar →</a></div>`,
    ],
  ],
};

const library = [
  [
    "NOVA Industries · Stellar Testnet",
    [
      ["nova-evidence.json", "NOVA payment evidence", "Scenario documents, guardian decisions, contribution weights and Stellar Testnet receipts.", "nova treasury shapley rewards claims"],
      ["nova-archive.json", "NOVA transaction archive", "Encoded transaction envelopes, results and metadata for the offline audit.", "nova testnet xdr receipts archive"],
    ],
  ],
  [
    "V13 · Testnet and model benchmark",
    [
      ["thirteen.json", "V13 vault manifest", "Soroban vault, WASM hash and deployment transactions.", "contract stellar"],
      ["trial13.json", "Archived V13 orders", "Five settlements, local model findings, veto and weighted claims.", "order 0 order 1 order 2 order 3 order 4 paid policy_held ai_stopped screening qwen llama nomic"],
      ["archive13.json", "V13 transaction archive", "Testnet envelopes, results and metadata for 36 transactions.", "xdr ledger evidence"],
      ["benchmark13.json", "Multi-model benchmark", "Accuracy and net financial value across 300 unseen synthetic invoices.", "nfv hybrid 540 qwen llama nomic sklearn"],
      ["contribution13.json", "Shapley contributions", "Marginal value of each specialist across 16 model combinations.", "nfv economics diagnostic"],
    ],
  ],
  [
    "V12 · Testnet and offline benchmark",
    [
      ["twelve.json", "V12 vault manifest", "Soroban vault, WASM hash and deployment transactions.", "contract stellar"],
      ["trial12.json", "Archived V12 orders", "Four settlements, ballots, veto and reward claims.", "order 0 order 1 order 2 order 3 paid policy_held ai_stopped"],
      ["archive12.json", "V12 transaction archive", "Testnet envelopes, results and metadata by transaction hash.", "xdr ledger evidence"],
      ["benchmark12.json", "Offline semantic baseline", "F1 scores and predictions for 96 synthetic cases.", "rules hybrid comparison"],
    ],
  ],
  [
    "Payment data",
    [
      [
        "bills10.json",
        "Invoices",
        "Three signed requests with amounts in stroops and destination wallets.",
        "supplier amount recipient 124500 0.01245",
      ],
      [
        "history10.json",
        "Starting payments",
        "Nine payment operations in one Testnet transaction.",
        "median history samples",
      ],
      [
        "plan10.json",
        "Payment policy",
        "Approved wallet, initial amounts and operator identifiers.",
        "recipient rules limits",
      ],
    ],
  ],
  [
    "Verification",
    [
      [
        "ten-records.json",
        "Witness reports",
        "Six signed statements per invoice, grouped by guardian seat.",
        "signatures opinions model",
      ],
      ["ten.json", "Vault manifest", "Contract address, code hash and public keys.", "soroban wasm"],
      [
        "archive10.json",
        "Settlement evidence",
        "Invoice approvals, transaction envelopes and XDR metadata.",
        "signatures receipts ledger",
      ],
    ],
  ],
  [
    "Accounting",
    [
      [
        "audit10.json",
        "Audit export",
        "Payment decisions, votes, transaction hashes and ledger references.",
        "paid held risk 124500",
      ],
      [
        "journal.txt",
        "Accounting journal",
        "Beancount entries for the invoices and the single payment.",
        "supplier 0.01245",
      ],
    ],
  ],
];
const sizes = new Map();
let returningFile;
function sizeLabel(bytes) {
  return bytes < 1024 ? bytes + " B" : (bytes / 1024).toFixed(1) + " KiB";
}
async function getSize(file, label) {
  try {
    if (!sizes.has(file)) {
      const response = await fetch(file, { method: "HEAD" });
      const bytes = Number(response.headers.get("content-length"));
      if (!response.ok || !bytes || response.headers.has("content-encoding")) return;
      sizes.set(file, bytes);
    }
    label.textContent = sizeLabel(sizes.get(file));
  } catch {
    // Hosts can omit Content-Length. A successful preview supplies the exact size.
  }
}

async function preview(row, file) {
  const box = row.querySelector(".gd-preview");
  box.innerHTML = '<p role="status">Loading preview…</p>';
  try {
    const response = await fetch(file);
    if (!response.ok) throw Error();
    const bytes = await response.arrayBuffer();
    if (!bytes.byteLength) throw Error();
    const raw = new TextDecoder().decode(bytes);
    const json = file.endsWith(".json");
    const formatted = json ? JSON.stringify(JSON.parse(raw), null, 2) : raw;
    if (!box.isConnected) return;
    sizes.set(file, bytes.byteLength);
    row.querySelector(".gd-size").textContent = sizeLabel(bytes.byteLength);
    box.innerHTML = snippet(formatted, file, json ? "json" : "text");
    box.querySelector("pre").dataset.raw = raw;
  } catch {
    box.innerHTML =
      '<p role="alert">Preview unavailable. Check your connection or download the original file.</p><button type="button">Retry preview</button>';
    box.querySelector("button").onclick = () => {
      preview(row, file);
      row.querySelector("h3").focus({ preventScroll: true });
    };
  }
}

function records(root, selected) {
  const replay = document.querySelector('[data-view="demo"] [data-queue] a[aria-current]')?.hash;
  const invoice = replay?.match(/^#demo\/([123])$/)?.[1];
  const returnLink = invoice
    ? `<a href="#demo/${invoice}/proof">← Back to invoice 0${invoice}</a>`
    : proof;
  const rows = [];
  const previous = returningFile;
  returningFile = undefined;
  root.innerHTML = `<div class="gd-library">
    <div class="gd-search"><input type="search" aria-label="Find evidence" placeholder="Search by file, topic or invoice ID" autocomplete="off">
    <span role="status"></span></div>
    <p class="gd-empty" hidden>No matching files. Try “wallet” or “JSON”.</p>
    ${library
      .map(
        ([group, files]) =>
          `<section><h2>${group}</h2>${files
            .map(([file, title, description, keywords]) => {
              const open = file === selected;
              const ids = group.startsWith("V") || file.startsWith("nova-") || ["history10.json", "plan10.json", "ten.json"].includes(file)
                ? ""
                : "V10-001 V10-002 V10-003 invoice 01 invoice 02 invoice 03";
              rows.push({
                file,
                open,
                search: [group, file, title, description, keywords, ids].join(" ").toLowerCase(),
              });
              return `<article class="gd-file">
        <div class="gd-info"><h3 tabindex="-1">${title}</h3><p>${description}</p>
          <div class="gd-meta"><code>${file}</code><span class="gd-size"></span></div>
        </div>
        <div class="gd-actions">
          <a href="#records${open ? "" : "/" + file}" aria-expanded="${open}" aria-label="${open ? "Close preview of" : "Preview"} ${title}">${open ? "Close" : "Preview"}</a>
          <a href="${file}" aria-label="Download ${file}" download>Download ↓</a>
        </div>
        ${open ? '<div class="gd-preview"></div>' : ""}
      </article>`;
            })
            .join("")}</section>`,
      )
      .join("")}
    <div class="gd-next"><a href="#v13">V13 Testnet proof →</a><a href="#v12">V12 Testnet proof →</a>${returnLink}</div>
  </div>`;
  const search = root.querySelector("input");
  const articles = [...root.querySelectorAll(".gd-file")];
  const count = root.querySelector(".gd-search span");
  const empty = root.querySelector(".gd-empty");
  const opened = rows.findIndex((r) => r.open);
  rows.forEach(({ file, open }, i) => {
    if (open) preview(articles[i], file);
    else getSize(file, articles[i].querySelector(".gd-size"));
  });
  const filter = () => {
    const terms = search.value.toLowerCase().trim().split(/\s+/);
    let visible = 0;
    articles.forEach((article, i) => {
      article.hidden = !terms.every((word) => rows[i].search.includes(word));
      if (!article.hidden) visible++;
    });
    root.querySelectorAll("section").forEach((group) => {
      group.hidden = !group.querySelector("article:not([hidden])");
    });
    count.textContent = visible + (visible === 1 ? " file" : " files");
    empty.textContent = "No matching files. Try “wallet” or “JSON”.";
    empty.hidden = visible !== 0;
  };
  // Retain a filtered library when opening a preview and restore the trigger on close.
  articles.forEach((row, i) => {
    row.querySelector(".gd-actions a").onclick = (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      returningFile = { index: i, query: search.value };
    };
  });
  if (previous) search.value = previous.query;
  search.oninput = filter;
  filter();
  if (selected && opened < 0) {
    empty.hidden = false;
    empty.textContent = "Unknown file. Choose one of the archived records below.";
  }
  if (!selected && previous) return articles[previous.index].querySelector(".gd-actions a");
  return articles[opened]?.querySelector("h3");
}

function jump(node) {
  node.focus({ preventScroll: true });
  node.scrollIntoView({ block: "start" });
}

function article(root, key, section, parts) {
  const language = root.querySelector("[data-lang][aria-pressed=true]")?.dataset.lang;
  root.innerHTML = `<div class="gd-layout">
    <nav class="gd-toc" aria-label="On this page"><strong>On this page</strong>
      ${parts.map(([slug, title]) => `<a href="#${key}/${slug}">${title}</a>`).join("")}
    </nav>
    <div class="gd-text">${parts
      .map(
        ([slug, title, content]) =>
          `<section><h2 tabindex="-1" data-topic="${slug}">${title}</h2>${content}</section>`,
      )
      .join("")}
    </div>
  </div>`;
  const tabs = root.querySelectorAll("[data-lang]");
  tabs.forEach((button) => {
    button.onclick = () => {
      tabs.forEach((other) => {
        other.setAttribute("aria-pressed", String(button === other));
        root.querySelector("#" + other.dataset.lang).hidden = button !== other;
      });
    };
  });
  if (language) root.querySelector('[data-lang="' + language + '"]')?.click();
  const links = [...root.querySelectorAll(".gd-toc a")];
  const headings = [...root.querySelectorAll("h2")];
  const active = Math.max(
    0,
    parts.findIndex(([slug]) => slug === section),
  );
  let current = active;
  links[current].setAttribute("aria-current", "location");
  const follow = () => {
    if (!links[0].offsetWidth) return;
    const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    const index = atEnd
      ? links.length - 1
      : Math.max(
          0,
          headings.findLastIndex((h) => h.getBoundingClientRect().top <= 90),
        );
    if (index === current) return;
    links[current].removeAttribute("aria-current");
    links[index].setAttribute("aria-current", "location");
    current = index;
  };
  window.addEventListener("scroll", follow, { passive: true });
  window.addEventListener("immune-route", () => window.removeEventListener("scroll", follow), {
    once: true,
  });
  links.forEach((link, i) => {
    link.onclick = (event) => {
      if (link.hash !== location.hash || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return;
      event.preventDefault();
      event.stopPropagation();
      jump(headings[i]);
    };
  });
  return section && parts[active][0] === section ? headings[active] : null;
}

export function renderGuide(key, num, viewer) {
  const root = document.getElementById(key + "-content");
  if (!root || root.hidden || (!viewer && key !== "records" && !Object.hasOwn(guides, key))) return;
  root.classList.add("gd");
  root.onclick = (event) => {
    const button = event.target.closest("[data-copy]");
    if (button) copy(button);
  };
  const target = key === "records"
    ? records(root, num)
    : article(root, key, num, viewer ? viewer.sections({ snippet, config, install, kit }) : guides[key]());
  viewer?.bind(root);
  if (target) {
    const focus = () => {
      if (target.isConnected && !root.hidden && target.getClientRects().length) jump(target);
    };
    const sheet = document.querySelector('link[rel="stylesheet"][href*="guide.css"]');
    if (sheet && !sheet.sheet) sheet.addEventListener("load", focus, { once: true });
    else requestAnimationFrame(focus);
  }
}
