// The guide follows rendered receipt states. It never participates in a vault decision.
(() => {
  const $ = (id) => document.getElementById(id);
  const pip = $("pip"),
    pad = $("launchpad"),
    motion = $("motion"),
    report = $("report"),
    invoices = $("invoices");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const rect = (node) => node.getBoundingClientRect();
  let engaged = false,
    parked = false,
    frame = 0,
    last = null,
    target = null;
  try {
    parked = localStorage.getItem("pip-paused") === "yes";
  } catch {}
  const stationary = () => parked || reduced.matches;
  const paint = (pose) => {
    const { x, y, size } = pose;
    pip.style.transform =
      "translate3d(" +
      (x - size / 2) +
      "px," +
      (y - size / 2) +
      "px,0) scale(" +
      size / 400 +
      ")";
    pip.style.visibility = "visible";
    last = pose;
  };
  const fit = (node, mode) => {
    const r = rect(node);
    return {
      x: r.left + r.width / 2,
      y: r.top + r.height / 2,
      size: r.width,
      mode,
    };
  };
  function locate() {
    const home = fit(pad, "home");
    const active = invoices.querySelector("[aria-pressed=true]");
    if (!active) return home;
    if (engaged && rect(invoices).top >= innerHeight) engaged = false;
    if (!engaged && home.y > home.size * 0.36 + 48) return home;
    const receipt = rect($("receipt")),
      card = rect(active),
      dock = $("check-dock");
    const check = report.dataset.check;
    if (
      check &&
      check !== "archive" &&
      rect(dock).top < innerHeight - 15 &&
      rect(dock).bottom > 72
    )
      return fit(dock, check);
    if (card.top > 55 && card.top < innerHeight - 20) {
      if (innerWidth <= 760)
        return {
          x: card.left + card.width / 2,
          y: card.top + 17,
          size: 40,
          mode: "invoice",
        };
      return {
        x: card.right - (card.width < 295 ? 32 : 47),
        y: card.top + card.height * 0.57,
        size: card.width < 295 ? 40 : 56,
        mode: "invoice",
      };
    }
    if (receipt.top < innerHeight && rect($("review-dock")).top > 60)
      return fit($("review-dock"), "review");
    if (rect(dock).bottom > 85 && rect(dock).top < innerHeight)
      return fit(dock, "review");
    for (const summary of document.querySelectorAll(".evidence summary")) {
      const r = rect(summary);
      if (r.top > 65 && r.bottom < innerHeight)
        return {
          x: r.right - 50,
          y: r.top + r.height / 2,
          size: 40,
          mode: "evidence",
        };
    }
    if (receipt.bottom > 90) return fit($("review-dock"), "review");
    return home;
  }
  function move(immediate = false, scrolling = false) {
    const next = locate();
    let start = last;
    // During a glide, keep following the moving anchor without restarting the flight.
    if (scrolling && next.mode === target?.mode) {
      target = next;
      if (!frame) paint(next);
      return;
    }
    cancelAnimationFrame(frame);
    frame = 0;
    if (
      target?.mode === "home" &&
      next.mode !== "home" &&
      start &&
      !stationary()
    ) {
      // Depart from the actual patrol position, including its CSS drift.
      const r = rect(pip.querySelector(".drift"));
      start = {
        x: r.left + r.width / 2,
        y: r.top + r.height / 2,
        size: Math.min(r.width, start.size),
      };
    }
    target = next;
    pip.dataset.mode = next.mode;
    if (
      !start ||
      stationary() ||
      immediate ||
      (start.x === next.x && start.y === next.y && start.size === next.size)
    ) {
      paint(next);
      return;
    }
    const begin = performance.now();
    const distance = Math.hypot(start.x - next.x, start.y - next.y);
    const duration = Math.min(740, 280 + distance * 0.55);
    const arc = Math.min(56, distance * 0.13);
    const fly = (now) => {
      const t = Math.min(1, (now - begin) / duration),
        u = 1 - (1 - t) ** 3;
      const next = target;
      const size = start.size + (next.size - start.size) * u;
      paint({
        x: start.x + (next.x - start.x) * u,
        y: start.y + (next.y - start.y) * u - arc * Math.sin(u * Math.PI),
        size,
      });
      frame = t < 1 ? requestAnimationFrame(fly) : 0;
    };
    frame = requestAnimationFrame(fly);
  }
  function setting() {
    const still = stationary();
    document.documentElement.classList.toggle("still", still);
    motion.hidden = reduced.matches;
    const label = still ? "Resume Pip" : "Pause Pip";
    motion.setAttribute("aria-label", label);
    motion.title = label;
    motion
      .querySelector("path")
      .setAttribute("d", still ? "M6 4l9 6-9 6Z" : "M6 5v10m8-10v10");
    move(true);
  }
  // Both the platform and the cards can fit on one tall screen.
  $("payments").addEventListener("click", (event) => {
    if (!event.target.closest("button, summary")) return;
    engaged = true;
    if (event.target.closest("summary")) move();
  });
  function returnHome() {
    engaged = false;
    move();
  }
  document
    .querySelectorAll('a[href="#ten"]')
    .forEach((el) => el.addEventListener("click", returnHome));
  motion.onclick = () => {
    engaged = false;
    parked = !parked;
    try {
      localStorage.setItem("pip-paused", parked ? "yes" : "no");
    } catch {}
    setting();
  };
  reduced.addEventListener("change", setting);
  let scrollFrame = 0;
  window.addEventListener(
    "scroll",
    () => {
      if (scrollFrame) return;
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0;
        if (scrollY <= 0) engaged = false;
        move(false, true);
      });
    },
    { passive: true },
  );
  new ResizeObserver(() => move(false, true)).observe(
    document.querySelector("main"),
  );
  const watch = new MutationObserver(() => move());
  watch.observe(report, { attributes: true, attributeFilter: ["data-check"] });
  watch.observe(invoices, {
    attributes: true,
    subtree: true,
    attributeFilter: ["aria-pressed", "hidden"],
  });
  window.addEventListener("resize", () => move(true));
  window.addEventListener("pageshow", () => move(true));
  setting();
})();
