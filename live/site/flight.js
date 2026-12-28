import { Pilot, clamp } from "./pilot.js?v=20261228-04";
import { Roaming, laneFor } from "./roaming.js?v=20261228-04";

const roaming = new Roaming();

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
let lastFrameScroll = 0;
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
  roaming.reset();
  pilot.cursor = undefined;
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
  const sign = goal.inward;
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
  roaming.reset();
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
    $(".queue .case:hover, .queue .case:focus")?.hash,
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
  const pos = pilot.projected;
  return !flyer.hidden && pos && Math.hypot(e.clientX - pos.x, e.clientY + scrollY - pos.y) < pos.size * 0.44;
}
document.addEventListener(
  "pointermove",
  (e) => {
    if (e.pointerType !== "mouse" || still()) return;
    resumeClock();
    pilot.watch(e.clientX, e.clientY + scrollY);
    wake();
  },
  { passive: true },
);
function forgetPointer() {
  if (!pilot.cursor) return;
  pilot.cursor = undefined;
  wake();
}
document.documentElement.addEventListener("pointerleave", forgetPointer);
window.addEventListener("blur", forgetPointer);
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
    if (pilot.cursor) pilot.cursor.y += scrollY - scrollBase;
    scrollBase = scrollY;
    if (!dirty && pilot.size) place(0, still());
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
function panelOpen() {
  return $("#global").classList.contains("open") || !$("#prefBox").hidden || !!$("dialog[open]");
}
new MutationObserver((records) => {
  if (!records.some((change) => change.target !== flyer)) return;
  // An overlay can open between two animation frames.
  if (panelOpen()) flyer.hidden = true;
  measure();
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
    a.next = a.focus ?? visible($(".heroActions .primary"));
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
    inward: -1,
    mobile: width <= 840,
  };
  const avoid = [
    ...document.querySelectorAll(
      ".mast .brand,.mast #global,.mast #prefs,#prefBox,.mast #menu,.mast .network,.hero .pitch,.queue,.workspace:not([hidden])",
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
  // Keep the approach toward the active control clear.
  const room = home ? Math.min(11, a.size * 0.042) : 0;
  if (!home && route !== "demo" && route !== "lab") a.size *= 0.8;
  while (a.size >= 32 && (!safe(a.x, a.y, a.size + 4) || !safe(a.x + a.inward * room, a.y, a.size + 4)))
    a.size -= 4;
  a.reach = room;
  if (a.size < 32) return;
  a.width = width;
  a.gutter = width - $(".mast .bound").getBoundingClientRect().right;
  attention(a);
  a.lane = laneFor(a, width, avoid, rect($(".hero")));
  a.obstacles = avoid;
  a.blocked = panelOpen();
  const change = goal && goal.name !== name;
  if (change && !still()) {
    const dx = (pilot.projected?.x ?? goal.x) - a.x,
      dy = (pilot.projected?.y ?? goal.y) - a.y;
    const length = Math.hypot(dx, dy);
    let from = 1;
    for (let u = 0; u <= 1; u += 4 / Math.max(length, 4)) {
      if (
        !safe(a.x + dx * u, a.y + dy * u, a.size + ((pilot.projected?.size ?? goal.size) - a.size) * u + 6)
      ) {
        from = Math.max(0, u - 0.04);
        break;
      }
    }
    if (flyer.hidden) from = 0;
    a.entry = {
      x: a.x + dx * from,
      y: a.y + dy * from + (from === 0 ? -a.size * 0.05 : 0),
      size: from === 1 ? (pilot.projected?.size ?? goal.size) : a.size * 0.76,
      fade: from < 1,
    };
  }
  return a;
}

function place(dt, calm) {
  const pos = roaming.project(goal, pilot, scrollY, innerHeight, dt, calm);
  pilot.projected = pos;
  const { x, y, size: s } = pos;
  const top = y - scrollY - s / 2;
  const blocked =
    goal.blocked ||
    goal.obstacles.some((r) => Math.abs(x - r.x) < (s + r.w) / 2 && Math.abs(y - r.y) < (s + r.h) / 2);
  flyer.hidden = blocked || top + s <= 0 || top >= innerHeight;
  if (flyer.hidden) return;
  flyer.style.transform = "translate3d(" + (x - s / 2) + "px," + top + "px,0) scale(" + s / baseSize + ")";
  flyer.style.opacity = String(pilot.opacity * (pos.opacity ?? 1));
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
    if (resize || goal?.name !== next.name) roaming.reset();
    pilot.aim(next, calm || !goal || resize);
    goal = next;
    if (flyer.hidden) {
      flyer.hidden = false;
      baseSize = flyer.offsetWidth || 250;
    }
  }
  if (!goal) return;
  const scrolled = scrollY !== lastFrameScroll;
  pilot.scrollSpeed = calm ? 0 : clamp((lastFrameScroll - scrollY) / Math.max(ms, 1), -1, 1);
  lastFrameScroll = scrollBase = scrollY;
  const dt = clamp(ms * 0.001, 0.001, 0.065);
  const steps = Math.ceil(dt * 120);
  for (let i = 0; i < steps; i++) pilot.step(dt / steps, calm);
  place(dt, calm);
  if (flyer.hidden) {
    prev = null;
    return;
  }
  flyer.style.setProperty("--shadow", String(0.94 - Math.abs(pilot.p.bank) - 0.2 * pilot.p.reach));
  if (flyer.dataset.dock !== goal.name) flyer.dataset.dock = goal.name;
  if (flyer.dataset.pose !== pilot.expression) flyer.dataset.pose = pilot.expression;
  if (flyer.dataset.motion !== pilot.state) flyer.dataset.motion = pilot.state;
  if (flyer.dataset.behavior !== pilot.behavior) flyer.dataset.behavior = pilot.behavior;
  if (ms < 90) slow = clamp(slow + (ms > 27 ? 1 : -0.19), 0, 24);
  if (slow > 14) low = true;
  const quality = low ? 1.25 : clamp(devicePixelRatio, 1.65, 2.25);
  // Avoid resizing the WebGL framebuffer every frame during the margin transition.
  const renderSize = pilot.projected.size <= 96 ? 96 : goal.size;
  const res = clamp(Math.ceil((renderSize * quality) / 16) * 16, 96, 640);

  const interval = goal.mobile || low ? 31 : 0;
  if (updated || (!calm && ts - drawn >= interval)) {
    actor.draw({ ...pilot.p, bank: pilot.p.bank + roaming.bank, res });
    drawn = ts;
  }
  if (calm) return;
  // Park the loop between intentional gestures. No idle WebGL draws or DOM writes.
  const delay = pilot.restFor();
  if (!scrolled && !roaming.busy && delay > 0.08) {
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
