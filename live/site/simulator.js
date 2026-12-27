const names = ["Routine invoice", "Price increase", "New recipient"];
const cap = 500000n;
const xlm = (n) => "0." + String(n).padStart(7, "0");
const compact = (n) => xlm(n).replace(/0{1,2}$/, "");
const ceiling = (median) => (5n * median) / 4n;
const short = (key) => key.slice(0, 5) + "…" + key.slice(-7);

function parseAmount(text) {
  const match = /^0*[.,](\d{1,7})$/.exec(text.trim());
  if (!match) return null;
  const value = BigInt(match[1].padEnd(7, "0"));
  return value > 0n && value <= 1000000n ? value : null;
}

// These comparisons explain the two gates. The verdict always comes from rolling().
function historyCheck({ median, mad }, value) {
  const delta = value - median;
  const over = 4n * delta > median;
  const unusual = 6745n * delta > 35000n * mad;
  const change = (100 * Number(delta)) / Number(median);
  const score = (0.6745 * Number(delta)) / Number(mad);
  return {
    median,
    over,
    unusual,
    hit: over && unusual,
    change:
      (delta > 0n ? "+" : "") +
      change.toFixed(delta * 4n !== median && change.toFixed(2) === "25.00" ? 4 : 2) +
      "%",
    score: score.toFixed(score.toFixed(2) === "3.50" ? 4 : 2),
  };
}

function explainHistory([original, latest]) {
  if (original.hit && latest.hit)
    return "The increase exceeds 25% <b>and</b> the modified Z-score exceeds 3.5 in both histories.";
  if (latest.hit && latest.median < original.median)
    return "Invoice 01 lowered the median. Only the latest history puts this request over <b>both</b> limits.";
  if (original.hit || latest.hit)
    return (
      "The request exceeds <b>both</b> limits in the " + (original.hit ? "original" : "latest") + " history."
    );
  if (original.unusual || latest.unusual)
    return "The Z-score exceeds 3.5, but the increase must <b>also</b> exceed 25% in the same history.";
  return "A history triggers a hold only when the increase exceeds 25% <b>and</b> the modified Z-score exceeds 3.5.";
}

function gapText(gap) {
  const count = gap < 0n ? -gap : gap;
  return gap === 0n
    ? "At the 25% limit"
    : count.toLocaleString("en-US") +
        (count === 1n ? " stroop" : " stroops") +
        (gap > 0n ? " above" : " below") +
        " the 25% limit";
}

function magnify(value) {
  const digits = xlm(value);
  return digits.slice(0, -1) + "<em>" + digits.slice(-1) + "</em>";
}

function renderChart(el, samples, check, value) {
  const paid = samples.map(Number);
  const lo = Math.min(...paid),
    hi = Math.max(...paid);
  const limit = ceiling(check.median);
  // Keep a common scale when switching histories or stepping across the line.
  const top = Math.max(127000, Number(limit), Number(value));
  const bottom = Math.min(88000, lo, Number(value ?? lo));
  const y = (n) => 17 + (69 * (top - Number(n))) / (top - bottom);
  const x = (i) => 2 + 9.25 * i;
  const last = paid.length - 1;
  const gap = value === null ? null : value - limit;
  const point = (n, i) => `<span class="sim-point"><span>${i + 1} · ${xlm(n)}</span></span>`;
  const close = gap !== null && gap >= -1n && gap <= 1n;
  el.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <rect x="0" y="${y(hi)}" width="100" height="${y(lo) - y(hi)}" fill="var(--wash)"/>
    <path d="M0 ${y(check.median)}H100" stroke="var(--muted)" stroke-dasharray="2 5" opacity=".6"/>
    <path d="M0 ${y(limit)}H100" stroke="var(--warn)" stroke-dasharray="5 4"/>
    ${
      value
        ? `<path d="M97 17V${y(value)}" stroke="var(--result)" stroke-dasharray="2 4" opacity=".55"/>
    <path d="M${x(last)} ${y(paid[last])}L97 ${y(value)}" stroke="var(--result)" stroke-width="2" stroke-dasharray="5 4"/>`
        : ""
    }
    <polyline points="${paid.map((n, i) => x(i) + "," + y(n)).join(" ")}" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"/>
    </svg>
    <span class="sim-limit">+25% · ${xlm(limit)}</span>
    ${paid.map(point).join("")}
    ${
      value
        ? `<span class="sim-dot"></span>
    <span class="sim-request">Request <b>${close ? magnify(value) : xlm(value)}</b></span>`
        : ""
    }
    ${close ? `<span class="sim-zoom">${gap === 0n ? "At limit" : gap > 0n ? "+1 stroop" : "−1 stroop"}</span>` : ""}`;
  el.style.setProperty("--ceiling", y(limit) + "%");
  el.style.setProperty("--request", y(value) + "%");
  el.querySelectorAll(".sim-point").forEach((point, i) => {
    point.style.left = x(i) + "%";
    point.style.top = y(paid[i]) + "%";
  });
  el.setAttribute(
    "aria-label",
    "Nine payments in XLM, oldest first: " +
      samples.map(xlm).join(", ") +
      ". Limit " +
      xlm(limit) +
      (value ? ". Request " + xlm(value) : "") +
      ".",
  );
}

export function sandbox(root, db, id) {
  const wallets = [db.h.to, db.bills[2].to];
  root.innerHTML = `<div class="sandbox sim">
    <div class="inputs">
      <div class="micro"></div>
      <div class="presets">${names.map((name, i) => `<button type="button" data-preset="${i}">${name}</button>`).join("")}</div>
      <div class="sim-label"><label for="quantity">Payment amount</label><span id="instant" aria-hidden="true"></span></div>
      <div class="sim-amount"><input id="quantity" aria-label="Payment amount in XLM" type="text" autocomplete="off" inputmode="decimal" maxlength="14"><span>XLM</span></div>
      <input aria-label="Adjust amount in XLM" id="adjust" type="range" min="1" max="1000000" step="1">
      <div class="sim-scale"><span>1 stroop</span><span>0.1 XLM</span></div>
      <label for="destination">Recipient wallet</label>
      <select id="destination">${wallets.map((address, i) => `<option value="${i}">${i ? "Different" : "Approved"} · ${short(address)}</option>`).join("")}</select>
      <div class="threshold">
        <div>Test the 25% limit</div>
        <button id="boundary" type="button">At limit <span></span></button>
        <button id="above" type="button">1 stroop above <span></span></button>
        <small>Both use the approved wallet. One stroop is 0.0000001 XLM.</small>
      </div>
    </div>
    <section id="prediction">
      <div class="sim-strip">
        <div data-perch="sim-wallet" aria-hidden="true"></div>
        <div class="sim-verdict" aria-live="polite" aria-atomic="true">
          <h2></h2><p></p>
        </div>
        <div data-perch="sim-threshold" aria-hidden="true"></div>
      </div>
      <div class="wallet-diff" hidden><div>Approved wallet<code>${short(wallets[0])}</code></div><b>≠</b><div>Requested wallet<code>${short(wallets[1])}</code></div></div>
      <div class="sim-history">
        <div class="sim-chart-head"><strong>Compare histories</strong>
          <div>${["Original", "Latest"].map((name, i) => `<button type="button" data-window="${i}">${name} 9</button>`).join("")}</div>
        </div>
        <div class="window-diff" hidden></div><div class="sim-plot" role="img"></div>
        <div class="sim-legend"><span></span><span></span></div>
        <table aria-label="History checks in XLM"><thead><tr><th>History</th><th>Median</th><th class="sim-ceiling">25% limit</th><th>Change<small>limit 25%</small></th><th>Modified Z<small>limit 3.5</small></th></tr></thead><tbody></tbody></table>
        <p class="sim-rule"></p>
      </div>
    </section>
    <div class="sim-policy">
      <div class="sim-checks"></div>
      <details><summary>View both histories, wallet addresses and score calculation</summary>
        <div class="sim-detail"></div>
      </details>
    </div>
    <div class="sim-footer"><p id="base"></p><a class="sim-replay">View original invoice →</a></div>
    <div class="more"><a href="#eight">What if an invoice is submitted twice? →</a><a href="#models">Score your model →</a></div>
  </div>`;
  const $ = (sel) => root.querySelector(sel);
  const amount = $("#quantity"),
    range = $("#adjust"),
    select = $("#destination");
  const prediction = $("#prediction");
  const shortcuts = [$("#boundary"), $("#above")];
  let baseline,
    windowIndex = 1;
  function react(mood, wallet, notify) {
    const target = wallet ? "sim-wallet" : "sim-threshold";
    root.querySelectorAll("[data-perch]").forEach((el) => {
      el.dataset.priority = el.dataset.perch === target ? "3" : "1";
    });
    if (notify) window.dispatchEvent(new CustomEvent("pip-react", { detail: { mood, target } }));
  }
  function refresh(notify = true) {
    const info = db.cases[baseline];
    const value = parseAmount(amount.value);
    const to = wallets[Number(select.value)];
    const limit = ceiling(info.risk.median);
    const edited = value !== BigInt(info.b.amount) || to !== info.b.to;
    $(".inputs .micro").textContent = edited
      ? "Based on invoice 0" + (baseline + 1) + " · EDITED"
      : "Use a starting request";
    root
      .querySelectorAll("[data-preset]")
      .forEach((el, i) => el.setAttribute("aria-pressed", String(!edited && i === baseline)));
    shortcuts.forEach((button, i) => {
      const target = limit + BigInt(i);
      button.setAttribute("aria-pressed", String(value === target && to === wallets[0]));
    });
    amount.setAttribute("aria-invalid", String(!value));
    $(".sim-policy").hidden = $(".sim-history table").hidden = $(".sim-rule").hidden = !value;
    const samples = windowIndex ? info.samples : db.anchor.samples;
    const active = windowIndex ? info.risk : info.old;
    root
      .querySelectorAll("[data-window]")
      .forEach((b, i) => b.setAttribute("aria-pressed", String(windowIndex === i)));
    renderChart($(".sim-plot"), samples, active, value);
    const paid = samples.map(Number);
    $(".sim-legend span").textContent =
      "Paid range " + compact(Math.min(...paid)) + "–" + compact(Math.max(...paid)) + " XLM";
    $(".sim-legend span:last-child").textContent = "Median " + compact(active.median);
    $(".inputs").classList.toggle("sim-invalid", !value);
    $(".wallet-diff").hidden = !value || to === wallets[0];
    $(".window-diff").hidden = !value || info.risk.median === info.old.median;
    if (!value) {
      prediction.className = "hold";
      $("#instant").className = "hold";
      $("#instant").textContent = "Invalid amount";
      $(".sim-verdict h2").textContent = "Enter an amount";
      $(".sim-verdict p").textContent = "Use 0.0000001 to 0.1 XLM, with up to seven decimal places.";
      react("error", false, notify);
      return;
    }
    range.value = String(value);
    range.style.setProperty("--fill", Number(value) / 10000 + "%");
    range.setAttribute("aria-valuetext", compact(value) + " XLM");
    const risk = db.rolling(db.anchor, info.samples, to, value, info.risk.spent);
    const held = risk.changed || risk.high || risk.budget;
    const checks = [info.old, risk].map((r) => historyCheck(r, value));
    const budget = 3n * info.old.median;
    const remaining = budget - risk.spent;
    const trigger = checks[0].hit && !checks[1].hit ? 0 : 1;
    const gap = value - ceiling(checks[trigger].median);
    let reason = gapText(gap);
    if (risk.changed) reason = "The wallet differs from the one on file.";
    else if (value > cap) reason = "Above the payment cap and remaining budget.";
    else if (risk.budget) reason = "Above the remaining budget.";
    else if (risk.high) reason += trigger ? " · Latest history" : " · Original history";
    else if (gap === 0n) reason += " · Equal is allowed";
    else if (!windowIndex && checks[0].median !== checks[1].median) reason += " · Latest history";
    else reason += " · Wallet matches";
    const verdict = held ? "Would hold" : "Passes policy";
    prediction.className = held ? "hold" : "release";
    $("#instant").className = prediction.className;
    $("#instant").textContent = verdict;
    $(".sim-verdict h2").textContent = verdict;
    $(".sim-verdict p").textContent = reason;

    $(".window-diff").innerHTML = checks
      .map((c, i) => {
        const d = value - ceiling(c.median);
        return (
          '<div data-block="' +
          c.hit +
          '" data-show="' +
          (i === windowIndex) +
          '"><span>' +
          (i ? "Latest" : "Original") +
          " · " +
          xlm(ceiling(c.median)) +
          "</span><strong>" +
          (d === 0n ? "At limit" : gapText(d).replace(" the 25% limit", "")) +
          (c.hit ? " · Hold" : "") +
          "</strong></div>"
        );
      })
      .join("");
    $(".sim-rule").innerHTML = explainHistory(checks);
    $(".sim-history tbody").innerHTML = checks
      .map(
        (c, i) => `<tr data-hit="${c.hit}">
      <th scope="row">${i ? "Latest" : "Original"}${c.hit ? " ↑" : ""}</th><td>${compact(c.median)}</td><td class="sim-ceiling">${xlm(ceiling(c.median))}</td>
      <td data-over="${c.over}">${c.change}</td><td data-over="${c.unusual}">${c.score}</td></tr>`,
      )
      .join("");
    const row = (label, fail, status, detail) =>
      `<div class="simrow" data-hit="${fail}"><span>${label}</span><strong>${fail ? "×" : "✓"} ${status}</strong><small>${detail}</small></div>`;
    $(".sim-checks").innerHTML =
      row("Wallet", risk.changed, risk.changed ? "Mismatch" : "Matches", short(to)) +
      row(
        "Budget",
        risk.budget,
        risk.budget ? "Over budget" : "Within budget",
        compact(remaining) + " XLM available",
      ) +
      row("Payment cap", value > cap, value > cap ? "Over cap" : "Within cap", compact(cap) + " XLM");
    $(".sim-requested").textContent = to;
    react(held ? "held" : "approved", risk.changed, notify);
  }
  function reset(i, notify = true) {
    baseline = i;
    windowIndex = 1;
    const info = db.cases[i];
    $(".sim-detail").innerHTML =
      `<table><thead><tr><th>Paid</th><th>Original (XLM)</th><th>Latest (XLM)</th></tr></thead>
      <tbody>${db.anchor.samples.map((n, i) => `<tr><th>${i + 1}</th><td>${xlm(n)}</td><td>${xlm(info.samples[i])}</td></tr>`).join("")}</tbody></table>
      <div><p>Modified Z = 0.6745 × (request − median) / median absolute deviation. The deviations are ${xlm(info.old.mad)} XLM (original) and ${xlm(info.risk.mad)} XLM (latest).</p>
      <p>The budget is three times the original median, or ${compact(3n * info.old.median)} XLM. Real payments also need signatures and guardian votes.</p>
      <p>Approved wallet<code>${wallets[0]}</code></p><p>Requested wallet<code class="sim-requested"></code></p></div>`;
    $("#base").textContent =
      "Before invoice 0" + (baseline + 1) + " · " + xlm(info.risk.spent) + " XLM spent";
    $(".sim-replay").href = "#demo/" + (baseline + 1);
    const limit = ceiling(info.risk.median);
    $("#boundary span").innerHTML = magnify(limit);
    $("#above span").innerHTML = magnify(limit + 1n);
    amount.value = xlm(db.bills[i].amount);
    select.value = db.cases[i].risk.changed ? "1" : "0";
    refresh(notify);
  }
  shortcuts.forEach(
    (button, i) =>
      (button.onclick = () => {
        amount.value = xlm(ceiling(db.cases[baseline].risk.median) + BigInt(i));
        windowIndex = 1;
        select.value = "0";
        refresh();
      }),
  );
  root.querySelectorAll("[data-preset]").forEach((el, i) => (el.onclick = () => reset(i)));
  root.querySelectorAll("[data-window]").forEach(
    (el, i) =>
      (el.onclick = () => {
        windowIndex = i;
        refresh();
      }),
  );
  amount.oninput = select.onchange = () => refresh();
  amount.onblur = () => {
    const value = parseAmount(amount.value);
    if (value) amount.value = xlm(value);
  };
  range.oninput = () => {
    amount.value = xlm(range.value);
    refresh();
  };
  reset(id, false);
}
