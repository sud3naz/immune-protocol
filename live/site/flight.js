import { Pilot, clamp } from "./pilot.js";
const $ = (s) => document.querySelector(s),
  flyer = $("#flyer"),
  mode = $("#mode"),
  reduced = matchMedia("(prefers-reduced-motion: reduce)");
const pilot = new Pilot();
let canvas = flyer.querySelector("canvas"),
  actor,
  raf = 0,
  dirty = true,
  prev,
  timer,
  route = "",
  goal,
  scrollBase = 0;
let viewport = innerWidth,
  stageChosen = true,
  low = false,
  slow = 0,
  drawn = -100,
  requested = "",
  previousKey = "";
const still = () => mode.value !== "interactive" || reduced.matches;
function wake() {
  if (actor && !raf && !document.hidden && mode.value !== "hidden") raf = requestAnimationFrame(tick);
}
function measure() {
  dirty = true;
  wake();
}
// Keep the document and the landing row together across a large, discrete
// scroll jump. Do not cancel wheel/touch events or change the scroll position.
// Transforms are only applied during catch-up, never to the fixed actor.
const paper = [...document.querySelectorAll("body > header, body > main, body > footer")];
let compensation = 0;
function alignPaper(pixels = 0) {
  if (pixels === compensation) return;
  compensation = pixels;
  for (const block of paper) block.style.translate = pixels ? "0 " + pixels + "px" : "";
}
function settings() {
  alignPaper();
  document.body.classList.remove("pip-pinned");
  pinned = false;
  cancelAnimationFrame(raf);
  raf = 0;
  prev = null;
  flyer.hidden = !actor || mode.value === "hidden";
  document.body.dataset.pip = mode.value;
  try {
    localStorage.setItem("immune-pip", mode.value);
  } catch {}
  measure();
}
try {
  mode.value = localStorage.getItem("immune-pip") || "interactive";
} catch {}
if (!mode.value) mode.value = "interactive";
mode.onchange = settings;
reduced.addEventListener("change", settings);
document.addEventListener("visibilitychange", () => {
  cancelAnimationFrame(raf);
  raf = 0;
  prev = null;
  alignPaper();
  if (!document.hidden) measure();
});
let settling,
  lastScroll = -Infinity;
window.addEventListener("pip-react", ({ detail: { mood, target } }) => {
  const key = [
    location.hash,
    target,
    mood,
    $("[data-preset][aria-pressed=true]")?.dataset.preset,
    $("[data-stage][aria-pressed=true]")?.dataset.stage,
    $(".queue .selected")?.hash,
  ].join("/");
  clearTimeout(settling);
  if (target.startsWith("sim-")) {
    pilot.engage();
    pilot.respond("thinking", "adjusting");
    requested = target;
    measure();
    settling = setTimeout(() => {
      if (document.body.dataset.route === "lab") pilot.respond(mood, key);
    }, 230);
    return;
  }
  if (key !== previousKey || target === "verify" || pilot.clock - pilot.reaction > 2) {
    pilot.respond(mood, key);
    previousKey = key;
    requested = target;
    measure();
  }
});
let down;
document.addEventListener("focusin", (e) => {
  if (compensation && e.target.matches("input,button,a,select,summary")) {
    alignPaper();
    measure();
  }
  if (pinned && e.target.matches("a,button,summary,input,textarea,select")) {
    const r = e.target.getBoundingClientRect();
    const inset = clamp(viewport * 0.09, 62, 100) * 1.25;
    if (r.top < inset) scrollBy(0, r.top - inset);
  }
});
document.addEventListener(
  "pointermove",
  (e) => {
    if (e.pointerType === "mouse") pilot.watch(e.clientX, e.clientY);
    else pilot.engage();
  },
  { passive: true },
);
document.addEventListener(
  "pointerdown",
  (e) => {
    pilot.engage();
    down = null;
    if (
      !flyer.hidden &&
      !e.target.closest("a,button,input,select,textarea,label,summary") &&
      Math.hypot(e.clientX - pilot.x, e.clientY - pilot.y - offset) < pilot.size * 0.44
    )
      down = e;
  },
  { passive: true },
);
document.addEventListener(
  "pointerup",
  (e) => {
    if (
      down &&
      down.pointerId === e.pointerId &&
      Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 6
    )
      pilot.tap();
    down = null;
  },
  { passive: true },
);
document.addEventListener("pointercancel", () => (down = null));
document.addEventListener(
  "click",
  (e) => {
    if (e.target.closest("[data-stage]")) stageChosen = true;
    if (e.target.closest(".case")) stageChosen = false;
  },
  true,
);
document.addEventListener("keydown", () => pilot.engage());
window.addEventListener(
  "scroll",
  () => {
    pilot.engage();
    lastScroll = performance.now();
    clearTimeout(timer);
    timer = setTimeout(measure, 135);
    wake();
  },
  { passive: true },
);
window.addEventListener("resize", measure);
new ResizeObserver(measure).observe($("main"));
new MutationObserver(measure).observe(document.body, {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ["data-route", "hidden", "open", "aria-pressed", "aria-current"],
});
document.fonts.ready.then(measure);
const box = (el) => el?.getBoundingClientRect();
function center(el) {
  const r = box(el);
  return r?.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
}
function bay(name) {
  const el = $('[data-perch="' + name + '"]'),
    r = box(el);
  if (!r?.width) return;
  return { ...center(el), size: r.width * 0.94, name };
}
function plan() {
  alignPaper();
  const section = document.body.dataset.route,
    changed = route !== section;
  if (!section) return;
  const w = document.documentElement.clientWidth,
    H = innerHeight;
  if (viewport !== w && pilot.X) {
    pilot.X.value *= w / viewport;
    pilot.X.v *= w / viewport;
    if (pilot.span) {
      pilot.startX *= w / viewport;
      pilot.span *= w / viewport;
    }
  }
  viewport = w;
  let a;
  if (changed) {
    if (route) {
      lastScroll = -Infinity;
      pilot.engage();
      pilot.contact = -100;
      pilot.over = undefined;
      if (pilot.key?.split("/")[0] !== location.hash.split("/")[0]) pilot.mood = "idle";
    }
    if (!["demo", "lab"].includes(section)) requested = "";
    route = section;
  }
  if (section === "demo") {
    const selected = $("[data-stage][aria-pressed=true]");
    if (!selected) return;
    const rail = box($(".readout")),
      stage = +selected.dataset.stage,
      focus = center(selected);
    const index = Number($(".workspace .case[aria-current=true]")?.hash.split("/")[1]) || 2;
    const verify = bay("verify");
    const gap = w - rail.right;
    const strip = bay("start");
    if (!strip || !focus) return;
    const size = strip.size;
    const side = gap > size + 8;
    let x = focus.x;
    if (stage === 3 && !stageChosen) {
      // Look down the invoice column selected by the user, then inspect its evidence.
      const invoice = center($(".workspace .case[aria-current=true]"));
      if (invoice) x = clamp(invoice.x, rail.left + size * 0.63, rail.right - size * 0.63);
    }
    a = {
      x,
      y: strip.y + size * 0.05,
      size,
      name: ["start", "note", "guardians", "finish"][stage],
      lane: "trace",
      focus,
      next: center(
        stage < 3
          ? $(".readout p")
          : index === 3
            ? $(".compare")
            : index === 1
              ? $(".decision h2")
              : $(".compare-price"),
      ),
    };
    if (side && strip.y < 58) {
      const focusNode = [
        ...document.querySelectorAll(".decision h2,.history,.slip-end,.proofline,.technical details[open]"),
      ]
        .map(center)
        .filter((v) => v && v.y > 50 && v.y < H - 50)
        .sort((a, b) => Math.abs(a.y - H * 0.47) - Math.abs(b.y - H * 0.47))[0];
      a = {
        x: w - gap * 0.5,
        y: clamp(focusNode?.y ?? H * 0.45, size * 0.6, H - size * 0.6),
        size,
        name: "reading",
        focus: focusNode,
        fixed: true,
      };
      if (verify && requested === "verify") a.focus = center($("#verify"));
    }
    if (stage === 3 && !a.fixed && index === 3) {
      a.compare = [center($(".compare div:first-child")), center($(".compare div:last-child"))];
    }
    a.edge = side ? w - gap * 0.5 : null;
    a.pin = !a.fixed;
  } else if (section === "lab") {
    const wallet = $('[data-perch="sim-wallet"]')?.dataset.priority === "3";
    const strip = bay(wallet ? "sim-wallet" : "sim-threshold");
    const header = bay("heading");
    const slider = center($("#adjust"));
    if (header && box($("#lab-content")).width <= 795) {
      a = { ...header, focus: wallet ? center($("#destination")) : slider, pin: true };
    } else {
      if (!strip) return;
      a = {
        ...strip,
        y: strip.y + strip.size * 0.05,
        lane: "lab",
        pin: true,
        focus: wallet ? center($("#destination")) : slider,
        next: center($(".sim-verdict h2")),
      };
    }
  } else {
    const choices = ["vault", "guide", "heading", "end"].map((n) => bay(n)).filter(Boolean);
    a =
      choices.find((v) => v.y > v.size * 0.3 && v.y < H + v.size * 0.32) ||
      choices.sort((a, b) => Math.abs(a.y - H / 2) - Math.abs(b.y - H / 2))[0];

    if (section === "home") a = bay("vault") || a;
    else if (section !== "how") a = bay("heading") || a;
    if (a) a.pin = true;
    if (a?.name === "vault") a.focus = center($(".queue .selected"));
  }
  if (!a) return;
  a.inward = a.x > w / 2 ? -1 : 1;
  if (a.name === "vault") a.inward = -1;
  scrollBase = scrollY;
  return a;
}
// A scroll changes the frame of reference, never the engine's velocity.
let offset = 0,
  pinned = false,
  waypoint,
  queued;
function applyScroll(dt) {
  const delta = scrollY - scrollBase;
  const desired = goal.fixed ? 0 : -delta;
  const limit = goal.size * 0.61;
  if (goal.name === "vault") {
    // The large hero becomes a reading companion as the dial scrolls out.
    const ratio = clamp((goal.y + desired - 50) / goal.size);
    const small = clamp(viewport * 0.09, 62, 100) * 0.94;
    const size = small + (goal.size - small) * ratio * ratio * (3 - 2 * ratio);
    pilot.to.viewSize = size;
  }
  const margin = goal.name === "vault" ? clamp(viewport * 0.09, 62, 100) * 0.94 * 0.61 : limit;
  const lock = goal.pin && goal.y + desired <= margin + 0.05;
  const high = (lock && pilot.Y.value + offset <= margin + 22) || waypoint?.top;
  if (Boolean(high) !== pinned) {
    document.body.classList.toggle("pip-pinned", !!high);
    pinned = !!high;
  }
  const target = lock ? margin - goal.y : desired;
  // Match small scrolls 1:1. A page jump changes the destination rather
  // than instantly moving the body by several hundred pixels.
  const dist = target - offset;
  if (still() || Math.abs(dist) < Math.max(19, dt * 900)) {
    // Once Pip reaches the reading margin, let the rest of a large
    // jump catch up over a few frames instead of cutting to the end.
    if (!still() && lock && compensation > 1 && goal.section === "demo") {
      alignPaper(Math.max(0, compensation - Math.max(1450, compensation * 25) * dt));
    } else alignPaper();
    return target;
  }
  const speed = Math.min(1220, Math.max(420, Math.abs(dist) * 9));
  const value = offset + Math.sign(dist) * Math.min(Math.abs(dist), speed * dt);
  // Below the top stop, there may be many screens worth of content.
  // Follow the native scroll up to that stop, then drop the residual.
  if (goal.pin && goal.section === "demo") {
    const travel = goal.y + value - margin;
    const excess = Math.max(0, margin - goal.y - desired);
    const paperOffset = value - target + excess;
    alignPaper(travel > 0 ? paperOffset : 0);
  } else alignPaper();
  return value;
}
function target(next) {
  const old = goal;
  const y = old ? clamp(pilot.Y.value + offset, pilot.size * 0.46, innerHeight - pilot.size * 0.46) : 0;
  // Change coordinate frames exactly once, before choosing a new waypoint.
  if (old) {
    old.y += y - pilot.Y.value;
    pilot.Y.value = y;
    offset = 0;
  }
  if (next.name === "vault" && next.y < clamp(viewport * 0.09, 62, 100) * 0.94 * 0.61) {
    // Recover the document anchor when scrolling back without chasing an
    // offscreen hero or changing frames twice.
    next.viewSize = clamp(viewport * 0.09, 62, 100) * 0.94;
    scrollBase += next.y - next.viewSize * 0.61;
    next.y = next.viewSize * 0.61;
  }
  if (next.pin && next.y < next.size * 0.61 && next.name !== "vault") {
    scrollBase += next.y - next.size * 0.61;
    next.y = next.size * 0.61;
  }
  // Keep navigation responsive. Only reveal rows in the path after the
  // actor clears them. No hiding or crossfading the character itself.
  if (old && old.section !== next.section && !still()) {
    const narrow = viewport < 761;
    const nodes =
      next.section === "lab"
        ? next.name === "heading"
          ? ".inputs"
          : ".sim-verdict,.sim-history"
        : next.section === "demo"
          ? narrow
            ? ".readout p,.decision,.slip"
            : ".rail,.readout p,.decision,.slip,.workspace .cases"
          : next.section === "home"
            ? ".pitch"
            : "";
    if (nodes) {
      const delay = clamp(
        243 + Math.abs(y - next.y) * 1.4 + Math.abs(pilot.size - next.size) * 1.65,
        260,
        820,
      );
      for (const node of document.querySelectorAll(nodes)) {
        const b = box(node);
        const pad = pilot.size * 0.49;
        if (
          b.top > Math.max(next.y, y) + pad ||
          b.bottom < Math.min(next.y, y) - pad ||
          b.left > Math.max(next.x, pilot.x) + pad ||
          b.right < Math.min(next.x, pilot.x) - pad
        )
          continue;
        const animation = node.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 165,
          delay,
          fill: "backwards",
        });
        const show = () => animation.cancel();
        node.addEventListener("focusin", show);
        animation.finished.catch(() => {}).finally(() => node.removeEventListener("focusin", show));
      }
    }
  }
  if (queued && queued.section === next.section && queued.fixed === next.fixed && !still()) {
    queued = next;
    if (!next.fixed) waypoint.y = next.y;
    return;
  }
  waypoint = queued = null;
  const side = next.edge ?? old?.edge;
  if (old && !still() && side && Boolean(next.fixed) !== Boolean(old.fixed) && old.section === next.section) {
    // Two orthogonal safe corridors. Leave the horizontal lane before descending.
    waypoint = next.fixed
      ? { ...next, x: side, y: next.size * 0.61, top: true }
      : { ...next, x: side, y: next.y, fixed: true };
    queued = next;
  }
  goal = waypoint || next;
  pilot.aim(goal, still());
}
function tick(ts) {
  raf = 0;
  if (document.hidden || mode.value === "hidden") return;
  const ms = prev == null ? 16 : ts - prev;
  prev = ts;
  // Finish following a large native scroll before rebasing coordinates.
  if (
    dirty &&
    goal &&
    !still() &&
    goal.section === document.body.dataset.route &&
    ts - lastScroll < 700 &&
    Math.abs(scrollY - scrollBase) > 120 &&
    !goal.fixed
  ) {
    const dest = Math.max(goal.size * 0.61, goal.y + scrollBase - scrollY);
    if (Math.abs(goal.y + offset - dest) > 1 || compensation > 1) {
      dirty = false;
      clearTimeout(timer);
      timer = setTimeout(measure, 48);
    }
  }
  if (dirty) {
    dirty = false;
    const next = plan();
    if (next) {
      next.section = route;
      target(next);
    }
  }
  if (!goal) return;
  if (queued && Math.hypot(pilot.X.value - goal.x, pilot.Y.value - goal.y) < 9) {
    goal = queued;
    queued = waypoint = null;
    pilot.aim(goal);
  }
  const priorOffset = offset;
  offset = applyScroll(Math.min(0.035, ms * 0.001));
  pilot.scrollOffset = offset;
  const calm = still();
  pilot.scrollSpeed = calm ? 0 : clamp((offset - priorOffset) / Math.max(1, ms), -1, 1);
  if (calm && goal.viewSize) pilot.S.value = goal.viewSize;
  const dt = Math.min(0.065, Math.max(0.001, ms * 0.001)),
    steps = Math.ceil(dt * 120);
  for (let i = 0; i < steps; i++) pilot.step(dt / steps, calm);
  const s = pilot.size,
    x = clamp(pilot.x, s * 0.44, viewport - s * 0.44),
    y = clamp(pilot.y + offset, s * 0.46, innerHeight - s * 0.46);
  flyer.style.transform = "translate3d(" + (x - s / 2) + "px," + (y - s / 2) + "px,0) scale(" + s / 250 + ")";
  flyer.style.setProperty("--shadow", String(0.97 - Math.abs(pilot.p.bank)));
  if (flyer.dataset.dock !== goal.name) flyer.dataset.dock = goal.name;
  if (flyer.dataset.pose !== pilot.expression) flyer.dataset.pose = pilot.expression;
  if (flyer.dataset.motion !== pilot.state) flyer.dataset.motion = pilot.state;
  flyer.hidden = false;
  slow = clamp(slow + (ms > 27 ? 1 : -0.19), 0, 24);
  if (slow > 14) low = true;
  const res = s > 154 ? (low ? 384 : 640) : low ? 150 : 232;
  const quiet = ["rest", "sleep"].includes(pilot.state);
  if (calm || !quiet || ts - drawn >= 65 || (pilot.p.blink > 0 && pilot.p.blink < 0.99)) {
    actor.draw({ ...pilot.p, res });
    drawn = ts;
  }
  if (!calm) wake();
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
  cancelAnimationFrame(raf);
  raf = 0;
  const { createPip } = await import("./puppet.js");
  actor?.dispose?.();
  actor = null;
  const replacement = canvas.cloneNode(false);
  canvas.replaceWith(replacement);
  canvas = replacement;
  actor = await createPip(canvas);
  flyer.dataset.renderer = "canvas";
  settings();
}
settings();
flyer.style.opacity = "1";
boot();
