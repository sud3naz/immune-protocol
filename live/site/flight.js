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
function settings() {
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

  if (!document.hidden) measure();
});
let settling;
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
document.addEventListener("keydown", () => pilot.engage());
window.addEventListener(
  "scroll",
  () => {
    pilot.engage();

    clearTimeout(timer);
    timer = setTimeout(measure, 50);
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
      pilot.engage();
      pilot.contact = -100;
      pilot.over = undefined;
      if (pilot.key?.split("/")[0] !== location.hash.split("/")[0]) pilot.mood = "idle";
    }
    if (!["demo", "lab"].includes(section)) requested = "";
    route = section;
  }
  const vault = bay("vault");
  const top = box($(".mast"));
  if (section === "home" && vault && vault.y > vault.size * 0.46 + top.bottom) {
    a = { ...vault, focus: center($(".queue .selected")) };
  } else {
    // The space between the wordmark and navigation is available even on phones.
    // The reading pages park in the outer margin when the viewport permits.
    const logo = box($(".brand"));
    const right = box(w <= 700 ? $("#prefs") : $("#global")).left;
    const left = logo.right;
    const stage = $("[data-stage][aria-pressed=true]");
    const wallet = requested === "sim-wallet";
    const selected = $(".workspace .case[aria-current=true]");
    const inspecting = $("#pathway")?.open;
    const mode =
      section === "demo"
        ? inspecting
          ? Number(stage?.dataset.stage ?? 3) / 3
          : (Number(selected?.hash.slice(-1) || 2) - 1) / 2
        : section === "lab"
          ? wallet
            ? 0
            : 1
          : 0.66;
    const size = Math.max(32, Math.min(top.height - 8, right - left - 6));
    const span = Math.max(0, right - left - size - 10);
    const x = (left + right) * 0.5 + (mode - 0.5) * Math.min(span, 330);
    let focus =
      section === "demo"
        ? center(requested === "verify" ? $("#verify") : inspecting ? stage : selected)
        : section === "lab"
          ? center(wallet ? $("#destination") : $("#adjust"))
          : center($(".article:not([hidden]) .primary") || $("#workTitle"));
    const zone = box($(section === "demo" ? ".workspace[data-view=demo]" : "[data-view=work]"));
    const spare = w - zone.right;
    const margin = zone.width && spare >= 110 && section !== "lab" && section !== "demo";
    a = {
      x: margin ? w - spare * 0.5 : x,
      y: margin ? H * 0.74 : top.height * 0.5,
      size: margin ? 74 : size,
      name:
        section === "demo"
          ? inspecting
            ? ["start", "note", "guardians", "finish"][stage?.dataset.stage ?? 3]
            : "invoice"
          : section === "lab"
            ? wallet
              ? "sim-wallet"
              : "sim-threshold"
            : "reading",
      lane: margin ? "paper" : "nav",
      focus,
      fixed: true,
    };
    if (section === "demo") a.next = center($(".decision h1"));
  }
  if (!a) return;
  a.inward = a.x > w / 2 ? -1 : 1;
  if (a.name === "vault") a.inward = -1;
  scrollBase = scrollY;
  return a;
}
// A scroll changes the frame of reference, never the engine's velocity.
let offset = 0;
function target(next) {
  if (goal) {
    pilot.Y.value += offset;
    offset = 0;
  }
  goal = next;
  pilot.aim(next, still());
}
function tick(ts) {
  raf = 0;
  if (document.hidden || mode.value === "hidden") return;
  const ms = prev == null ? 16 : ts - prev;
  prev = ts;
  if (dirty) {
    dirty = false;
    const next = plan();
    if (next) {
      next.section = route;
      target(next);
    }
  }
  if (!goal) return;
  const priorOffset = offset;
  const desired = goal.fixed ? 0 : Math.max(62 + goal.size * 0.46 - goal.y, scrollBase - scrollY);
  offset += still() ? desired - offset : clamp(desired - offset, -1.2 * ms, 1.2 * ms);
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
  // Keep the payment and document layers opaque while Pip crosses the page.
  const safeNav = goal.lane === "nav" && Math.abs(y - goal.y) < 6 && s < goal.size + 5;
  flyer.toggleAttribute("data-travel", !safeNav);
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
