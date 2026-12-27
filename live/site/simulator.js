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
    score: mad === 0n ? "undefined" : score.toFixed(score.toFixed(2) === "3.50" ? 4 : 2),
  };
}

function priceChecks(info, value) {
  return [info.old, info.risk].map((r) => historyCheck(r, value));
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
  if (risk.changed) {
    const other = risk.budget
      ? "Also over budget."
      : risk.high ? "The price check also failed." : "The amount passes.";
    return `The recipient differs from the approved wallet. ${other}`;
  }
  if (value > cap) return `Over the ${compact(cap)} XLM payment cap and the remaining budget.`;
  if (risk.budget) return `Only ${compact(remaining)} XLM remains in the budget.`;
  const [original, latest] = checks;
  const active = original.hit && !latest.hit ? original : latest;
  const gap = value - ceiling(active.median);
  if (active.hit)
    return `${gapText(gap)} the ${active === latest ? "latest" : "original"} 25% limit, with a modified Z-score of ${active.score} (limit 3.5).`;
  if (gap === 0n) return "Exactly at the 25% limit. One more stroop would stop this payment.";
  if (active.over) return "The increase exceeds 25%, but the modified Z-score is within 3.5.";
  if (active.unusual) return "The Z-score exceeds 3.5, but the increase is within 25%.";
  return "The wallet matches and the amount is within the spending limits.";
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

// Both rows share a zoomed XLM axis. Never inflate a one-stroop gap for visibility.
function renderChart(chart, checks, value, selected) {
  const limits = checks.map((c) => ceiling(c.median));
  const points = [...limits, value].map(Number);
  const low = Math.min(...points);
  const high = Math.max(...points);
  const span = Math.max(2400, (high - low) * 1.25);
  const center = (low + high) / 2;
  const position = (n) => 50 + (100 * (Number(n) - center)) / span + "%";
  chart.style.setProperty("--request", position(value));
  chart.querySelectorAll("[data-window]").forEach((button, i) => {
    const gap = value - limits[i];
    button.style.setProperty("--limit", position(limits[i]));
    button.setAttribute("aria-pressed", String(i === selected));
    button.classList.toggle("trigger", checks[i].hit);
    button.querySelector(".sim-gap").textContent = gapText(gap);
    button.querySelector(".sim-price").textContent = xlm(limits[i]);
  });
  const c = checks[selected];
  chart.querySelector(".sim-legend").textContent =
    `${selected ? "Latest" : "Original"} median ${compact(c.median)} XLM · ${c.change} · ${c.hit ? "Price check failed" : "Price check passed"}`;
}

export function sandbox(root, db, id) {
  const wallets = [db.h.to, db.bills[2].to];
  root.innerHTML = `<div class="sandbox sim">
    <div class="sim-presets" role="group" aria-label="Starting invoice">
      ${names.map((name, i) => `<button type="button" data-preset="${i}"><span>0${i + 1}</span><span>${name}</span></button>`).join("")}
    </div>
    <div class="sim-inputs">
      <div class="sim-label"><label for="quantity">Payment amount</label><button type="button" class="sim-reset">Reset</button></div>
      <div class="sim-amount">
        <input id="quantity" aria-label="Payment amount in XLM" type="text" autocomplete="off" inputmode="decimal" spellcheck="false">
        <span>XLM</span>
        <button type="button" data-step="-1" aria-label="Subtract one stroop" title="Subtract one stroop">−</button>
        <button type="button" data-step="1" aria-label="Add one stroop" title="Add one stroop">+</button>
      </div>
      <input aria-label="Adjust amount in XLM" id="adjust" type="range" min="1" max="1000000" step="1">
    </div>
    <section id="prediction">
      <div data-perch="sim-wallet" hidden></div>
      <div data-perch="sim-threshold" hidden></div>
      <div class="sim-verdict" aria-live="polite" aria-atomic="true">
        <h2></h2><p id="sim-reason"></p>
      </div>
    </section>
    <div class="sim-controls">
      <div class="sim-shortcuts">
        <div class="sim-tests" role="group" aria-label="Try the latest price limit">
          <button id="boundary" type="button">At latest limit <span></span></button>
          <button id="above" type="button">1 stroop above <span></span></button>
        </div>
        <p class="sim-unit">1 stroop = 0.0000001 XLM</p>
      </div>
      <div class="sim-wallet">
        <label for="destination">Recipient wallet</label>
        <select id="destination">${wallets.map((address, i) => `<option value="${i}">${i ? "Different" : "Approved"} · ${short(address)}</option>`).join("")}</select>
      </div>
    </div>
    <div class="sim-history">
      <div class="sim-key"><span>Request</span><span>25% limit (XLM)</span></div>
      <div class="sim-chart-head" role="group" aria-label="Compare price limits. Select a history to inspect its median. Both count toward the decision.">
        ${["Original", "Latest"].map((name, i) => `<button type="button" data-window="${i}" aria-controls="sim-comparison">
          <span>${name} 9</span><span class="sim-price"></span><span class="sim-gap"></span>
          <span class="sim-plot" aria-hidden="true"><i></i></span>
        </button>`).join("")}
      </div>
      <p class="sim-legend" id="sim-comparison"></p>
      <p class="sim-window-note"></p>
    </div>
    <details class="sim-policy">
      <summary><span>Detailed calculations</span><span class="sim-compliance"></span></summary>
      <div class="sim-checks"></div>
      <table aria-label="History checks in XLM"><thead><tr><th>Price check</th><th>Original 9</th><th>Latest 9</th></tr></thead><tbody></tbody></table>
      <p class="sim-rule"></p>
      <div class="sim-detail"></div>
      <p id="base"></p>
      <div class="sim-links"><a href="#eight">Duplicate payments →</a><a href="#models">Score your model →</a></div>
    </details>
    <a class="sim-replay"></a>
  </div>`;
  const $ = (sel) => root.querySelector(sel);
  const amount = $("#quantity"),
    range = $("#adjust"),
    select = $("#destination");
  const prediction = $("#prediction");
  const policy = $(".sim-policy");
  const shortcuts = [$("#boundary"), $("#above")];
  let lastReaction,
    baseline,
    windowIndex = 1;
  function react(mood, wallet, notify) {
    const target = wallet ? "sim-wallet" : "sim-threshold";
    const reaction = mood + "/" + target;
    if (lastReaction === reaction) return;
    lastReaction = reaction;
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
    $(".sim-reset").disabled = !edited;
    root.querySelectorAll("[data-step]").forEach((el) => {
      const next = value === null ? 0n : value + BigInt(el.dataset.step);
      el.disabled = next < 1n || next > 1000000n;
    });
    shortcuts.forEach((button, i) => {
      const target = limit + BigInt(i);
      button.setAttribute("aria-pressed", String(value === target));
    });
    amount.setAttribute("aria-invalid", String(!value));
    policy.hidden = !value;
    if (!value) amount.setAttribute("aria-describedby", "sim-reason");
    else amount.removeAttribute("aria-describedby");
    $(".sim-history").hidden = !value;
    range.disabled = !value;
    if (!value) {
      prediction.className = "sim-error";
      $(".sim-verdict h2").textContent = "Enter an amount";
      $(".sim-verdict p").textContent = "Use 0.0000001 to 0.1 XLM, with up to seven decimal places.";
      react("error", false, notify);
      return;
    }
    const checks = priceChecks(info, value);
    renderChart($(".sim-history"), checks, value, windowIndex);
    range.value = String(value);
    range.style.setProperty("--progress", ((Number(value) - 1) / 999999) * 100 + "%");
    range.setAttribute("aria-valuetext", compact(value) + " XLM");
    const risk = db.rolling(db.anchor, info.samples, to, value, info.risk.spent);
    const held = risk.changed || risk.high || risk.budget;
    const remaining = 3n * info.old.median - risk.spent;
    prediction.className = held ? "hold" : "release";
    $(".sim-verdict h2").textContent = held ? "Would hold" : "Passes policy";
    $(".sim-verdict p").textContent = reasonFor(risk, value, remaining, checks);
    $(".sim-compliance").textContent = [
      risk.changed ? "Wallet mismatch" : "Wallet matched",
      risk.budget ? "Over budget" : "Within budget",
      value > cap ? "Over cap" : "Within cap",
    ].join(" · ");
    react(held ? "held" : "approved", risk.changed, notify);
    if (policy.open) renderDetails(value, to, checks, risk, remaining);
  }
  policy.ontoggle = () => {
    if (policy.open) refresh(false);
  };
  function renderDetails(value, to, checks, risk, remaining) {
    $(".sim-rule").innerHTML = explainHistory(checks);
    const metric = (name, format, flag) =>
      `<tr><th scope="row">${name}</th>${checks
        .map((c) => `<td data-over="${!!c[flag]}">${format(c)}</td>`)
        .join("")}</tr>`;
    $(".sim-policy tbody").innerHTML =
      metric("Median", (c) => compact(c.median)) +
      metric("25% limit", (c) => xlm(ceiling(c.median))) +
      metric("Increase", (c) => c.change, "over") +
      metric("Modified Z", (c) => c.score, "unusual") +
      metric("Price check", (c) => c.hit ? "Hold" : "Pass", "hit");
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
  }
  function reset(i, notify = true) {
    if (baseline !== i) lastReaction = undefined;
    baseline = i;
    // Keep the wallet in place even when switching recipients changes the verdict.
    $(".sim").classList.toggle("sim-recipient", i === 2);
    root.querySelectorAll("[data-preset]").forEach((el, index) => {
      el.setAttribute("aria-pressed", String(index === baseline));
    });
    windowIndex = 1;
    const info = db.cases[i];
    $(".sim-window-note").textContent = info.old.median > info.risk.median
      ? "Invoice 01 lowered the median. Both histories count."
      : "Both histories start with the same nine payments.";
    $(".sim-detail").innerHTML =
      `<table><thead><tr><th>Paid</th><th>Original (XLM)</th><th>Latest (XLM)</th></tr></thead>
      <tbody>${db.anchor.samples.map((n, i) => `<tr><th>${i + 1}</th><td>${xlm(n)}</td><td>${xlm(info.samples[i])}</td></tr>`).join("")}</tbody></table>
      <div><p>The latest nine payments range from ${compact(Math.min(...info.samples.map(Number)))} to ${compact(Math.max(...info.samples.map(Number)))} XLM.</p>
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
  $(".sim-reset").onclick = () => reset(baseline);
  root.querySelectorAll("[data-step]").forEach((button) => {
    button.onclick = () => {
      const current = parseAmount(amount.value);
      if (current === null) return;
      amount.value = xlm(current + BigInt(button.dataset.step));
      refresh();
    };
  });
  shortcuts.forEach(
    (button, i) =>
      (button.onclick = () => {
        amount.value = xlm(ceiling(db.cases[baseline].risk.median) + BigInt(i));
        refresh();
      }),
  );
  root.querySelectorAll("[data-preset]").forEach((el, i) => {
    el.onclick = () => {
      // Keep the starting invoice shareable without adding entries for local edits.
      if (/^#lab(?:\/[123])?$/.test(location.hash))
        history.replaceState(history.state, "", "#lab/" + (i + 1));
      reset(i);
    };
  });
  root.querySelectorAll("[data-window]").forEach(
    (el, i) =>
      (el.onclick = () => {
        windowIndex = i;
        const value = parseAmount(amount.value);
        if (value) {
          const info = db.cases[baseline];
          const checks = priceChecks(info, value);
          renderChart($(".sim-history"), checks, value, i);
        }
      }),
  );
  // A software keyboard can shrink the visual viewport without resizing the page.
  // Scroll only while editing, and only if the verdict would otherwise be obscured.
  function revealVerdict() {
    if (document.activeElement !== amount || innerWidth > 840) return;
    const viewport = window.visualViewport;
    const top = viewport?.offsetTop ?? 0;
    const bottom = top + (viewport?.height ?? innerHeight);
    const field = amount.getBoundingClientRect();
    const verdict = prediction.getBoundingClientRect();
    const start = Math.min(field.top, verdict.top) - top - 12;
    const overflow = Math.max(field.bottom, verdict.bottom) - bottom + 12;
    // When the keyboard leaves too little room for both, keep the input visible.
    const scroll = Math.max(field.bottom - bottom + 12, Math.min(start, Math.max(0, overflow)));
    if (scroll) window.scrollBy(0, scroll);
  }
  amount.onfocus = () => {
    window.visualViewport?.addEventListener("resize", revealVerdict);
    revealVerdict();
  };
  amount.oninput = () => {
    refresh();
    revealVerdict();
  };
  select.onchange = () => refresh();
  amount.onblur = () => {
    window.visualViewport?.removeEventListener("resize", revealVerdict);
    const value = parseAmount(amount.value);
    if (value) amount.value = xlm(value);
  };
  range.oninput = () => {
    amount.value = xlm(range.value);
    refresh();
  };
  reset(id, false);
}
