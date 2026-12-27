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

function reasonFor(risk, value, remaining, checks) {
  if (value > cap) return `The request exceeds the ${compact(cap)} XLM cap and the remaining budget.`;
  if (risk.budget) return `Only ${compact(remaining)} XLM remains in the budget.`;
  const [original, latest] = checks;
  const c = original.hit && !latest.hit ? original : latest;
  const which = c === latest ? "latest" : "original";
  if (c.hit)
    return `The request exceeds the ${which} median by ${c.change.slice(1)} (limit 25%). The modified Z-score is ${c.score} (limit 3.5).`;
  if (value === ceiling(c.median))
    return "Exactly 25% above the median is allowed. One more stroop would trigger a hold.";
  if (c.over) return `The increase exceeds 25%, but the modified Z-score is ${c.score} (limit 3.5).`;
  if (c.unusual)
    return `The modified Z-score exceeds 3.5, but the increase of ${c.change.slice(1)} is within 25%.`;
  return "The wallet matches. The amount is within the 25% limit and the remaining budget.";
}

function gapText(gap) {
  if (gap === 0n) return "At limit";
  const count = gap < 0n ? -gap : gap;
  return (
    count.toLocaleString("en-US") + (count === 1n ? " stroop" : " stroops") + (gap > 0n ? " above" : " below")
  );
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
  const x = (i) => 2 + 9 * i;
  const last = paid.length - 1;
  const gap = value === null ? null : value - limit;
  const labelY = Math.min(y(value), y(hi));
  const close = gap !== null && gap >= -1n && gap <= 1n;
  el.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" fill="none">
    <rect x="0" y="${y(hi)}" width="100" height="${y(lo) - y(hi)}" fill="var(--wash)"/>
    <path d="M0 ${y(check.median)}H100" stroke="var(--muted)" stroke-dasharray="2 5" opacity=".65"/>
    <path d="M0 ${y(limit)}H100" stroke="var(--warn)" stroke-dasharray="5 4"/>
    <polyline points="${paid.map((n, i) => x(i) + "," + y(n)).join(" ")}" stroke="var(--ink)" stroke-width="1.8" stroke-linejoin="round"/>
    ${
      value
        ? `<path d="M98 ${labelY}V${y(value)}" stroke="var(--result)" stroke-dasharray="2 3"/>
    <path d="M${x(last)} ${y(paid[last])}L98 ${y(value)}" stroke="var(--result)" stroke-width="2" stroke-dasharray="5 4"/>`
        : ""
    }
    </svg>
    <span class="sim-limit" style="top:${y(limit)}%">25% limit · ${xlm(limit)}</span>
    ${paid.map((n, i) => `<span class="sim-point" style="left:${x(i)}%;top:${y(n)}%"><span>${i + 1} · ${xlm(n)}</span></span>`).join("")}
    ${
      value
        ? `<span class="sim-dot" style="top:${y(value)}%"></span>
      <span class="sim-request" style="top:${labelY}%">Request · ${close ? magnify(value) : xlm(value)}</span>`
        : ""
    }`;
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
    <div class="sim-presets" role="group" aria-label="Starting invoice">
      ${names.map((name, i) => `<button type="button" data-preset="${i}">${name}</button>`).join("")}
      <a class="sim-replay"></a>
    </div>
    <div class="sim-inputs">
      <label for="quantity">Payment amount</label>
      <div class="sim-amount"><input id="quantity" aria-label="Payment amount in XLM" type="text" autocomplete="off" inputmode="decimal" maxlength="14"><span>XLM</span></div>
      <input aria-label="Adjust amount in XLM" id="adjust" type="range" min="1" max="1000000" step="1">
      <div class="sim-scale"><span>1 stroop</span><span>0.1 XLM</span></div>
      <div class="sim-wallet">
        <label for="destination">Recipient</label>
        <select id="destination">${wallets.map((address, i) => `<option value="${i}">${i ? "Different" : "Approved"} · ${short(address)}</option>`).join("")}</select>
      </div>
    </div>
    <div class="sim-tests" role="group" aria-label="Test the latest amount limit">
      <button id="boundary" type="button">At latest limit <span></span></button>
      <button id="above" type="button">1 stroop above <span></span></button>
      <small>Tests use the latest nine payments.</small>
    </div>
    <section id="prediction">
      <div data-perch="sim-wallet" hidden></div>
      <div data-perch="sim-threshold" hidden></div>
      <div class="sim-verdict" aria-live="polite" aria-atomic="true">
        <h2></h2><p id="sim-reason"></p>
      </div>
      <div class="sim-history">
        <p class="sim-window-note">Both histories count. Select one to plot.</p><div class="sim-chart-head" role="group" aria-label="Choose which nine payments to plot. Both histories count toward the decision.">
          ${["Original", "Latest"].map((name, i) => `<button type="button" data-window="${i}">${name} 9 <span></span><small></small></button>`).join("")}
        </div>
        <div class="sim-plot" role="img"></div>
        <div class="sim-legend"><span></span><span></span></div>
      </div>
    </section>
    <details class="sim-policy">
      <summary>Decision details</summary>
      <div class="sim-checks"></div>
      <table aria-label="History checks in XLM"><thead><tr><th>History</th><th>Median</th><th>25% limit</th><th>Change</th><th>Modified Z</th></tr></thead><tbody></tbody></table>
      <p class="sim-rule"></p>
      <div class="sim-detail"></div>
      <p id="base"></p>
      <div class="sim-links"><a href="#eight">Duplicate payments →</a><a href="#models">Score your model →</a></div>
    </details>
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
    root.querySelectorAll("[data-preset]").forEach((el, i) => {
      el.setAttribute("aria-pressed", String(!edited && i === baseline));
      el.classList.toggle("sim-source", i === baseline);
    });
    shortcuts.forEach((button, i) => {
      const target = limit + BigInt(i);
      button.setAttribute("aria-pressed", String(value === target));
    });
    amount.setAttribute("aria-invalid", String(!value));
    $(".sim-policy").hidden = !value;
    if (!value) amount.setAttribute("aria-describedby", "sim-reason");
    else amount.removeAttribute("aria-describedby");
    const samples = windowIndex ? info.samples : db.anchor.samples;
    const active = windowIndex ? info.risk : info.old;
    const checks = value ? [info.old, info.risk].map((r) => historyCheck(r, value)) : [];
    root.querySelectorAll("[data-window]").forEach((b, i) => {
      b.setAttribute("aria-pressed", String(windowIndex === i));
      const check = checks[i];
      b.querySelector("span").textContent = check?.change ?? "";
      b.querySelector("small").textContent = check ? gapText(value - ceiling(check.median)) : "";
      b.classList.toggle("trigger", !!check?.hit);
    });
    $(".sim-plot").classList.toggle("trigger", !!checks[windowIndex]?.hit);
    renderChart($(".sim-plot"), samples, active, value);
    $(".sim-legend span").textContent = "Median " + compact(active.median) + " XLM";
    $(".sim-legend span:last-child").textContent = !value
      ? ""
      : checks[windowIndex].hit
        ? "Triggers a hold"
        : "No hold from this history";
    if (!value) {
      prediction.className = "sim-error";
      $(".sim-verdict h2").textContent = "Enter an amount";
      $(".sim-verdict p").textContent = "Use 0.0000001 to 0.1 XLM, with up to seven decimal places.";
      react("error", false, notify);
      return;
    }
    range.value = String(value);
    range.setAttribute("aria-valuetext", compact(value) + " XLM");
    const risk = db.rolling(db.anchor, info.samples, to, value, info.risk.spent);
    const held = risk.changed || risk.high || risk.budget;
    const remaining = 3n * info.old.median - risk.spent;
    prediction.className = held ? "hold" : "release";
    $(".sim-verdict h2").textContent = held ? "Would hold" : "Passes policy";
    $(".sim-verdict p").textContent = risk.changed
      ? `The recipient ${short(to)} doesn’t match the approved wallet ${short(wallets[0])}.`
      : reasonFor(risk, value, remaining, checks);
    $(".sim-rule").innerHTML = explainHistory(checks);
    $(".sim-policy tbody").innerHTML = checks
      .map(
        (c, i) => `<tr data-hit="${c.hit}">
      <th scope="row">${i ? "Latest" : "Original"}${c.hit ? " ↑" : ""}</th><td>${compact(c.median)}</td><td>${xlm(ceiling(c.median))}</td>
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
      <div><p>One stroop is 0.0000001 XLM. The latest nine payments range from ${compact(Math.min(...info.samples.map(Number)))} to ${compact(Math.max(...info.samples.map(Number)))} XLM.</p>
      <p>Modified Z = 0.6745 × (request − median) / median absolute deviation. The deviations are ${xlm(info.old.mad)} XLM (original) and ${xlm(info.risk.mad)} XLM (latest).</p>
      <p>The budget is three times the original median, or ${compact(3n * info.old.median)} XLM. Real payments also need signatures and guardian votes.</p>
      <p>Approved wallet<code>${wallets[0]}</code></p><p>Requested wallet<code class="sim-requested"></code></p></div>`;
    $("#base").textContent =
      "Before invoice 0" + (baseline + 1) + " · " + xlm(info.risk.spent) + " XLM spent";
    $(".sim-replay").textContent = "Replay invoice 0" + (baseline + 1) + " →";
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
