import { Pilot, clamp } from "./pilot.js";

const $ = (selector) => document.querySelector(selector);
const flyer = $("#flyer");
const mode = $("#mode");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const still = () => mode.value !== "interactive" || reduced.matches;
const pilot = new Pilot();
let canvas = flyer.querySelector("canvas");
let actor, loading, goal, prev, route, target, gesture, lastDecision, settling, scheduled, hoverTimer;
let wakeAt,
  dozedAt,
  lastInput = -Infinity;
function resumeClock() {
  if (dozedAt == null) return;
  pilot.clock += Math.min(wakeAt, performance.now() - dozedAt) / 1000;
  dozedAt = null;
  prev = null;
}
let raf = 0,
  dirty = true,
  scrollBase = 0,
  baseSize = 250,
  drawn = -Infinity;
let low = false,
  slow = 0,
  dragging = false;

function wake() {
  resumeClock();
  clearTimeout(scheduled);
  if (actor && !raf && !document.hidden && mode.value !== "hidden") raf = requestAnimationFrame(tick);
}
function measure() {
  dirty = true;
  wake();
}
function pause() {
  resumeClock();
  cancelAnimationFrame(raf);
  clearTimeout(scheduled);
  raf = 0;
  prev = null;
}
function settings() {
  pause();
  document.body.dataset.pip = mode.value;
  try {
    localStorage.setItem("immune-pip", mode.value);
  } catch {}
  if (mode.value === "hidden") {
    flyer.hidden = true;
    goal = null;
    return;
  }
  if (!actor && !loading) loading = boot();
  measure();
}
try {
  mode.value = localStorage.getItem("immune-pip") || "interactive";
} catch {}
if (!mode.value) mode.value = "interactive";
mode.onchange = settings;
reduced.addEventListener("change", settings);
document.addEventListener("visibilitychange", () => {
  pause();
  if (!document.hidden) measure();
});

// All positions are in document space. The mast and the invoice scroll with their content.
function rect(el) {
  const r = el?.getBoundingClientRect();
  if (!r?.width || !r.height) return null;
  return { x: r.left + r.width / 2, y: scrollY + r.top + r.height / 2, w: r.width, h: r.height };
}
function visible(el) {
  const r = rect(el);
  return r && r.y >= scrollY && r.y < scrollY + innerHeight ? r : null;
}
// Finish the departure on the outgoing page. A route can replace the entire
// flight corridor with controls, so never animate a large canvas across the new text.
let departure;
window.addEventListener("immune-leave", (event) => {
  if (still() || flyer.hidden || !actor || document.hidden || !goal || !flyer.animate) return;
  if (departure) {
    event.detail.done = departure.done;
    return;
  }
  const { width, height, top } = flyer.getBoundingClientRect();
  if (!width || top + height <= 0 || top >= innerHeight) return;
  const sign = goal.name === "vault" ? 1 : -1;
  const keys = [
    { transform: "none", opacity: 1 },
    { transform: "translateY(2px) scale(.98)", opacity: 1, offset: 0.23 },
    { transform: "translate(" + sign * 6 + "%,-8%) scale(.64)", opacity: 0 },
  ];
  const animation = canvas.animate(keys, {
    duration: 168,
    easing: "cubic-bezier(.4,0,.5,1)",
    fill: "forwards",
  });
  const done = Promise.race([
    animation.finished.catch(() => {}),
    new Promise((r) => setTimeout(r, 205)),
  ]).then(() => {
    if (departure?.animation !== animation) return;
    flyer.hidden = true;
    animation.cancel();
    departure = null;
    measure();
  });
  departure = { animation, done };
  event.detail.done = done;
});
function syncRoute() {
  const current = document.body.dataset.route;
  if (current === route) return;
  resumeClock();
  // The next view may already contain text underneath the old hero position.
  if (goal?.name === "vault" && current !== "home" && current !== "how") flyer.hidden = true;
  route = current;
  clearTimeout(hoverTimer);
  clearTimeout(settling);
  dragging = false;
  lastDecision = target = gesture = null;
  pilot.resetAttention();
}
function decision() {
  const flags = $("#prediction")?.classList;
  if (flags?.contains("hold")) return "held";
  if (flags?.contains("release")) return "approved";
}
function finishEdit() {
  if (route !== "lab" || dragging || !gesture) return;
  const { mood, key } = gesture;
  gesture = null;
  // Invalid input has no verdict. Keep the previous completed decision.
  if (mood !== "error") {
    if (lastDecision && mood !== lastDecision) pilot.respond(mood, key);
    lastDecision = mood;
  }
  measure();
}
window.addEventListener("pip-react", ({ detail: { mood, target: requested } }) => {
  resumeClock();
  syncRoute();
  target = requested;
  const key = [
    location.hash,
    target,
    mood,
    $(".decision [data-window][aria-pressed=true]")?.dataset.window,
    $(".queue .selected, .queue [aria-current=true], .queue .case:hover, .queue .case:focus")?.hash,
  ].join("/");
  if (target === "vault") {
    clearTimeout(hoverTimer);
    const link = $(".queue .case:hover, .queue .case:focus");
    const react = () => {
      resumeClock();
      pilot.respond(mood, key);
      measure();
    };
    if (link) {
      hoverTimer = setTimeout(() => {
        if (link.matches(":hover,:focus")) react();
      }, 135);
    } else react();
    return;
  }
  if (target?.startsWith("sim-")) {
    if (route !== "lab") return;
    if (!gesture) pilot.respond("thinking", "adjusting");
    gesture = { mood, key };
    clearTimeout(settling);
    if (!dragging) settling = setTimeout(finishEdit, 230);
  } else {
    pilot.respond(mood, key);
  }
  measure();
});

// Observe edits even when the simulator coalesces repeated verdicts.
document.addEventListener("input", (event) => {
  if (!event.target.matches("#quantity,#adjust")) return;
  resumeClock();
  if (pilot.clock - lastInput > 1.2 && !gesture) {
    target = "sim-threshold";
    pilot.respond("observe", "amount");
    measure();
  }
  lastInput = pilot.clock;
});
let down;
function overPip(e) {
  return !flyer.hidden && Math.hypot(e.clientX - pilot.x, e.clientY + scrollY - pilot.y) < pilot.size * 0.44;
}
document.addEventListener(
  "pointermove",
  (e) => {
    if (e.pointerType !== "mouse" || still()) return;
    // The pointer can invite eye contact, but is never a gaze target.
    if (overPip(e)) {
      resumeClock();
      pilot.watch(e.clientX, e.clientY + scrollY);
      wake();
    } else if (pilot.cursor) {
      pilot.cursor = undefined;
      wake();
    }
  },
  { passive: true },
);
document.addEventListener(
  "pointerdown",
  (e) => {
    if (e.target.closest("#adjust")) dragging = true;
    down = overPip(e) && !e.target.closest("a,button,input,select,textarea,label,summary") ? e : null;
  },
  { passive: true },
);
function release(e) {
  if (dragging) {
    dragging = false;
    finishEdit();
  }
  if (
    e.type === "pointerup" &&
    down?.pointerId === e.pointerId &&
    Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 6 &&
    !still()
  ) {
    resumeClock();
    pilot.tap();
    wake();
  }
  down = null;
}
document.addEventListener("pointerup", release);
document.addEventListener("pointercancel", release);
window.addEventListener("blur", release);
window.addEventListener(
  "scroll",
  () => {
    if (!goal) return;
    if (goal.y + goal.size / 2 < scrollY || goal.y - goal.size / 2 > scrollY + innerHeight) {
      flyer.hidden = true;
      if (dirty) return;
      pause();
      return;
    }
    // Reproject before the next frame callback, including on instant scroll restoration.
    if (!flyer.hidden && pilot.size) place();
    wake();
  },
  { passive: true },
);
window.addEventListener("resize", measure);
document.addEventListener("transitionend", (e) => {
  if (e.target.matches(".decision .threshold")) measure();
});
window.addEventListener("immune-route", () => {
  syncRoute();
  measure();
});
const resize = new ResizeObserver(measure);
document
  .querySelectorAll("main,.mast,[data-perch=vault],[data-perch=dock]")
  .forEach((el) => resize.observe(el));
new MutationObserver((records) => {
  if (records.some((change) => change.target !== flyer)) measure();
}).observe(document.body, {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ["data-route", "hidden", "open", "aria-pressed", "aria-current", "aria-expanded"],
});
document.fonts.ready.then(measure);

function attention(a) {
  if (a.name === "vault") {
    a.focus = visible($(".queue .case:hover, .queue .case:focus"));
    a.next = visible($("#invoiceSlip .why")) || visible($("#invoiceSlip"));
    a.focus ??= a.next;
  } else if (route === "demo") {
    const selected = $("[data-view=demo] .case[aria-current=true]");
    a.invoice = Number(selected?.hash.split("/")[1] || location.hash.split("/")[1]);
    a.focus = visible(selected);
    a.next = visible($(".decision .verdict strong"));
    if (target === "verify") {
      a.next = a.focus = visible($("#verify"));
      a.invoice = null;
    } else if (a.invoice === 1) {
      a.focus = visible($(".decision h1")) || a.focus;
    } else if (a.invoice === 2) {
      const request = visible($(".decision .marker"));
      const limit = visible($(".decision .threshold"));
      if (request && limit) a.compare = [request, limit];
    } else if (a.invoice === 3) {
      const pair = [...document.querySelectorAll(".decision .wallets code")].map(visible);
      if (pair.length === 2 && pair.every(Boolean)) a.compare = pair;
    }
  } else if (route === "lab") {
    if (!gesture) lastDecision = decision() ?? lastDecision;
    a.focus = visible($(target === "sim-wallet" ? "#destination" : "#adjust"));
    a.next = visible($(".sim-verdict h2")) ?? a.focus;
  } else {
    a.reading = true;
  }
}

// Check the whole swept footprint, including a little clearance for hands and ears.
// When the next page already occupies the path, enter inside the new empty slot.
function plan() {
  syncRoute();
  if (!route) return;
  const home = route === "home" || route === "how";
  const labDock = route === "lab" && rect($("[data-perch=bench]"));
  const name = home ? "vault" : labDock ? "bench" : "dock";
  const slot = rect($('[data-perch="' + name + '"]'));
  if (!slot) return;
  const width = document.documentElement.clientWidth;
  const a = {
    x: slot.x,
    y: slot.y,
    size: Math.min(slot.w, slot.h) * (home ? 0.94 : 0.9),
    name,
    inward: home ? 1 : -1,
    mobile: width <= 840,
  };
  const avoid = [
    ...document.querySelectorAll(
      ".mast .brand,.mast #global,.mast #prefs,#prefBox,.mast #menu,.mast .network,.hero .pitch,#invoiceSlip,.queue,.workspace:not([hidden])",
    ),
  ]
    .filter((el) => !labDock || !el.classList.contains("workspace"))
    .map(rect)
    .filter(Boolean);
  if (labDock) {
    for (const node of document.querySelectorAll(".workhead h1,.workhead p,.sim-presets,#tabs")) {
      const range = document.createRange();
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (r.width)
        avoid.push({ x: r.left + r.width / 2, y: scrollY + r.top + r.height / 2, w: r.width, h: r.height });
    }
  }
  const safe = (x, y, s) =>
    x >= s / 2 &&
    x <= width - s / 2 &&
    !avoid.some((r) => Math.abs(r.x - x) < r.w / 2 + s / 2 + 2 && Math.abs(r.y - y) < r.h / 2 + s / 2 + 2);
  // Reserve the actual approach distance rather than letting an alert cover the slip.
  const room = home ? Math.min(11, a.size * 0.042) : 0;
  if (home && a.mobile) a.x -= Math.min(room, Math.max(0, a.x - 64));
  if (!home && route !== "demo" && route !== "lab") a.size *= 0.8;
  while (a.size >= 32 && (!safe(a.x, a.y, a.size + 4) || !safe(a.x + room, a.y, a.size + 4))) a.size -= 4;
  a.reach = room;
  if (a.size < 32) return;
  attention(a);
  const change = goal && goal.name !== name;
  if (change && !still()) {
    const dx = (pilot.x ?? goal.x) - a.x,
      dy = (pilot.y ?? goal.y) - a.y;
    const length = Math.hypot(dx, dy);
    let from = 1;
    for (let u = 0; u <= 1; u += 4 / Math.max(length, 4)) {
      if (!safe(a.x + dx * u, a.y + dy * u, a.size + ((pilot.size ?? goal.size) - a.size) * u + 6)) {
        from = Math.max(0, u - 0.04);
        break;
      }
    }
    if (flyer.hidden) from = 0;
    a.entry = {
      x: a.x + dx * from,
      y: a.y + dy * from + (from === 0 ? -a.size * 0.05 : 0),
      size: from === 1 ? (pilot.size ?? goal.size) : a.size * 0.76,
      fade: from < 1,
    };
  }
  return a;
}

function place() {
  const s = pilot.size;
  flyer.style.transform =
    "translate3d(" +
    (pilot.x - s / 2) +
    "px," +
    (pilot.y - scrollY - s / 2) +
    "px,0) scale(" +
    s / baseSize +
    ")";
}

function tick(ts) {
  raf = 0;
  if (document.hidden || mode.value === "hidden") return;
  const ms = prev == null ? 16 : ts - prev;
  prev = ts;
  const calm = still();
  // A deep link can start below the mast. Render the first visible pose even in calm mode.
  const updated = dirty || flyer.hidden;
  if (dirty) {
    dirty = false;
    const next = plan();
    if (!next) {
      flyer.hidden = true;
      goal = null;
      return;
    }
    const resize =
      goal &&
      goal.name === next.name &&
      (Math.hypot(next.x - goal.x, next.y - goal.y) > 1 || next.size !== goal.size);
    pilot.aim(next, calm || !goal || resize);
    goal = next;
    if (flyer.hidden) {
      flyer.hidden = false;
      baseSize = flyer.offsetWidth || 250;
    }
  }
  if (!goal) return;
  const scrolled = scrollY !== scrollBase;
  pilot.scrollSpeed = calm ? 0 : clamp((scrollBase - scrollY) / Math.max(ms, 1), -1, 1);
  scrollBase = scrollY;
  if (goal.y + goal.size / 2 < scrollY || goal.y - goal.size / 2 > scrollY + innerHeight) {
    flyer.hidden = true;
    prev = null;
    return;
  }
  flyer.hidden = false;
  const dt = clamp(ms * 0.001, 0.001, 0.065);
  const steps = Math.ceil(dt * 120);
  for (let i = 0; i < steps; i++) pilot.step(dt / steps, calm);
  place();
  flyer.style.opacity = String(pilot.opacity);
  flyer.style.setProperty("--shadow", String(0.94 - Math.abs(pilot.p.bank) - 0.2 * pilot.p.reach));
  if (flyer.dataset.dock !== goal.name) flyer.dataset.dock = goal.name;
  if (flyer.dataset.pose !== pilot.expression) flyer.dataset.pose = pilot.expression;
  if (flyer.dataset.motion !== pilot.state) flyer.dataset.motion = pilot.state;
  if (flyer.dataset.behavior !== pilot.behavior) flyer.dataset.behavior = pilot.behavior;
  if (ms < 90) slow = clamp(slow + (ms > 27 ? 1 : -0.19), 0, 24);
  if (slow > 14) low = true;
  const quality = low ? 1.25 : clamp(devicePixelRatio, 1.65, 2.25);
  const res = clamp(Math.ceil((goal.size * quality) / 16) * 16, 96, 640);

  const interval = goal.mobile || low ? 31 : 0;
  if (updated || (!calm && ts - drawn >= interval)) {
    actor.draw({ ...pilot.p, res });
    drawn = ts;
  }
  if (calm) return;
  // Park the loop between intentional gestures. No idle WebGL draws or DOM writes.
  const delay = pilot.restFor();
  if (!scrolled && delay > 0.08) {
    if (delay === Infinity) return;
    dozedAt = performance.now();
    wakeAt = delay * 1000;
    scheduled = setTimeout(wake, wakeAt);
  } else wake();
}
async function boot() {
  try {
    const { createPip } = await import("./shell.js");
    actor = createPip(canvas);
    flyer.dataset.renderer = "3d";
    canvas.addEventListener("webglcontextlost", fallback, { once: true });
    settings();
  } catch {
    await fallback();
  }
}
async function fallback() {
  pause();
  const { createPip } = await import("./puppet.js");
  actor?.dispose?.();
  actor = null;
  const replacement = canvas.cloneNode(false);
  canvas.replaceWith(replacement);
  canvas = replacement;
  try {
    actor = await createPip(canvas);
  } catch {
    flyer.hidden = true;
    return;
  }
  flyer.dataset.renderer = "canvas";
  settings();
}
settings();
