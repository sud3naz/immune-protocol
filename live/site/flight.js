// One articulated guide. Payment decisions only enter through the view layer.
import { createPip } from "./puppet.js";
const flyer = document.querySelector("#flyer"),
  canvas = flyer.querySelector("canvas"),
  actor = createPip(canvas);
const mode = document.querySelector("#mode"),
  reduced = matchMedia("(prefers-reduced-motion: reduce)"),
  touch = matchMedia("(pointer:coarse)");
const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n)),
  random = (a, b) => a + Math.random() * (b - a);
let now = () => performance.now(),
  frame,
  drawn = 0,
  lastAction = now(),
  blinkAt = now() + 2600,
  roamAt = now() + 8000;
let focusUntil = 0,
  target = "",
  mood = "idle",
  reaction = 0,
  route = "",
  anchors = [],
  position,
  flight,
  active,
  gazeX = 0,
  gazeY = 0,
  mouse,
  dirty = true,
  alarm;
try {
  mode.value = localStorage.getItem("immune-pip") || "interactive";
} catch {}
if (!mode.value) mode.value = "interactive";
const animated = () => mode.value === "interactive" && !reduced.matches;
function wake() {
  if (!frame && !document.hidden && mode.value !== "hidden") frame = requestAnimationFrame(tick);
}
function update() {
  dirty = true;
  wake();
}
function setting() {
  cancelAnimationFrame(frame);
  frame = 0;
  flight = null;
  clearTimeout(alarm);
  flyer.hidden = mode.value === "hidden";
  document.body.dataset.pip = mode.value;
  try {
    localStorage.setItem("immune-pip", mode.value);
  } catch {}
  update();
}
mode.onchange = setting;
reduced.addEventListener("change", setting);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    cancelAnimationFrame(frame);
    frame = 0;
    clearTimeout(alarm);
  } else update();
});
function react(detail) {
  const t = now();
  if (detail.mood !== mood || t - reaction > 780) reaction = t;
  mood = detail.mood;
  target = detail.target;
  focusUntil = t + 2600;
  roamAt = t + random(9000, 14500);
  update();
}
window.addEventListener("pip-react", (e) => react(e.detail));
function input(e) {
  lastAction = now();
  if (e.type === "pointermove" && !touch.matches) mouse = { x: e.clientX, y: e.clientY };
  if (
    e.type === "pointerdown" &&
    position &&
    !flyer.hidden &&
    Math.hypot(e.pageX - position.x, e.pageY - position.y) < position.s * 0.38
  )
    react({ mood: "success", target: active });
  wake();
}
for (const evt of ["pointermove", "pointerdown", "keydown"])
  document.addEventListener(evt, input, { passive: true });
let scrollAt = 0,
  returnAt = 0;
window.addEventListener(
  "scroll",
  () => {
    scrollAt = lastAction = now();
    update();
  },
  { passive: true },
);
function relocate() {
  flyer.hidden = true;
  flight = null;
  position = null;
  active = null;
  update();
}
window.addEventListener("resize", relocate);
new MutationObserver(() => {
  if (
    route !== document.body.dataset.route &&
    ![route, document.body.dataset.route].every((r) => r === "home" || r === "how")
  )
    relocate();
}).observe(document.body, { attributes: true, attributeFilter: ["data-route"] });
new ResizeObserver(update).observe(document.querySelector("main"));
new MutationObserver(update).observe(document.querySelector("main"), {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ["hidden", "data-priority", "open"],
});
function locate(t) {
  const list = [];
  for (const node of document.querySelectorAll("[data-perch]")) {
    const r = node.getBoundingClientRect(),
      name = node.dataset.perch,
      s = Math.min(r.width, r.height) * 0.94;
    if (s < 20 || r.bottom < r.height * 0.55 || r.top > innerHeight - r.height * 0.55) continue;
    const cy = r.top + r.height / 2;
    let weight = (+node.dataset.priority || 0) * 0.62 + 1 - Math.abs(cy / innerHeight - 0.44);
    if (t < focusUntil && name === target) weight += 6;
    if (name === "inspect" && cy < innerHeight * 0.67) weight += 1.35;
    if (name === "end") weight -= 0.7;
    if (name === "guide" && cy < innerHeight * 0.66) weight += 2.3;
    list.push({ x: r.left + scrollX + r.width / 2, y: cy + scrollY, s, name, weight });
  }
  return list.sort((a, b) => b.weight - a.weight);
}
// Thread the flight behind controls and real text instead of floating over either.
function obstacles(a, b) {
  const boxes = [],
    left = Math.min(a.x, b.x) - 140,
    right = Math.max(a.x, b.x) + 140,
    top = Math.min(a.y, b.y) - 120,
    bottom = Math.max(a.y, b.y) + 120;
  function add(rect) {
    let x = rect.left + scrollX,
      y = rect.top + scrollY,
      w = rect.width,
      h = rect.height;
    if (w && h && x < right && y < bottom && x + w > left && y + h > top)
      boxes.push([x - 3, y - 3, w + 6, h + 6]);
  }
  const tree = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      return n.nodeValue.trim() &&
        !n.parentElement.closest("[hidden],script,style,option,details:not([open]),pre")
        ? 1
        : 2;
    },
  });
  const rng = document.createRange();
  for (let n = tree.nextNode(); n; n = tree.nextNode()) {
    rng.selectNodeContents(n);
    for (const r of rng.getClientRects()) add(r);
  }
  for (const el of document.querySelectorAll(
    "button,input,textarea,select,summary,a:not(.skip),pre,figure,table,.readout p,.sim-verdict p,.sim-verdict h2,.pitch p,.sim-plot,.case,header,.gl-case",
  ))
    add(el.getBoundingClientRect());
  return boxes;
}
function begin(to, t) {
  active = to.name;
  const from = position,
    dist = from ? Math.hypot(to.x - from.x, to.y - from.y) : 0;
  if (
    !animated() ||
    !from ||
    from.name === to.name ||
    (dist < 3 && Math.abs(from.s - to.s) < 2) ||
    from.y - scrollY < -from.s ||
    from.y - scrollY > innerHeight + from.s
  ) {
    flight = null;
    position = to;
    return;
  }
  const across = from.name && Math.abs(from.y - to.y) < 5 && Math.abs(from.x - to.x) > 60;
  const span = clamp(460 + dist * 0.48, 500, 1050);
  const blocks = obstacles(from, to);
  const viaDial = from.name === "vault" || to.name === "vault";
  // Flatten the middle of a cross-panel flight into a reserved strip below the text.
  const trace = to.name === "start" || to.name === "finish";
  const lane = trace ? Math.max(52, (document.querySelector(".readout")?.offsetHeight || 0) * 0.5 - 5) : -52;
  function sample(k) {
    const f = k * k * (3 - 2 * k),
      lift = Math.sin(k * Math.PI);
    const coast = clamp((k - 0.18) / 0.64),
      u = across ? coast * coast * (3 - 2 * coast) : f;

    const sail = across ? 1 - Math.pow(1 - lift * lift, 5) : lift;
    const arc = across ? lane * sail : -Math.min(65, dist * 0.14) * lift * lift;
    const size = from.s + (to.s - from.s) * f;
    const s = across ? size * (1 - sail) + 24 * sail : size * (1 - (viaDial ? 0.66 : 0.34) * lift);
    const x = clamp(
      from.x + (to.x - from.x) * u + (viaDial ? lift * Math.min(214, innerWidth * 0.28) : 0),
      s / 2,
      document.documentElement.clientWidth - s / 2,
    );
    return { x, y: from.y + (to.y - from.y) * f + arc, s };
  }
  // Predict occlusion once per journey. Fade the whole rig into the panel edge.
  const alpha = [];
  for (let i = 0; i <= 80; i++) {
    const { x, y, s } = sample(i / 80);
    const d = blocks.reduce(
      (d, [l, t, w, h]) =>
        Math.min(d, Math.max(Math.max(l - x, x - l - w) - s * 0.43, Math.max(t - y, y - t - h) - s * 0.52)),
      Infinity,
    );
    alpha.push(clamp((d - 2) / 11));
  }
  for (let i = 1; i <= 80; i++) alpha[i] = Math.min(alpha[i], alpha[i - 1] + 0.145);
  for (let i = 79; i >= 0; i--) alpha[i] = Math.min(alpha[i], alpha[i + 1] + 0.145);
  flight = { from, to, start: t, span, sample, alpha };
}
function tick(t) {
  frame = 0;
  if (document.hidden || mode.value === "hidden") return;
  const moving = animated(),
    section = document.body.dataset.route,
    quiet = !["home", "how", "lab", "demo"].includes(section);
  if (route !== section) {
    if (route && !(["home", "how"].includes(section) && ["home", "how"].includes(route))) {
      position = null;
      flight = null;
      flyer.hidden = true;
    }
    route = section;
    dirty = true;
    active = null;
    if (section !== "demo" && target !== "vault") {
      focusUntil = 0;
      mood = "idle";
    }
  }
  if (returnAt && t >= returnAt) {
    returnAt = 0;
    dirty = true;
  }
  if (dirty) {
    dirty = false;
    anchors = locate(t);
    if (!anchors.length) {
      flyer.hidden = true;
      position = null;
      flight = null;
      active = null;
      return;
    }
    if (
      t - scrollAt < 70 &&
      scrollAt &&
      moving &&
      !flight &&
      active &&
      anchors[0].name !== active &&
      Math.abs(anchors[0].y - position.y) < innerHeight * 1.2
    ) {
      clearTimeout(alarm);
      alarm = setTimeout(update, 95);
      return;
    }
    let to = anchors[0];
    const prior = flight?.to || position;
    if (
      !prior ||
      active !== to.name ||
      Math.abs(to.s - prior.s) > 1 ||
      Math.hypot(to.x - prior.x, to.y - prior.y) > 2
    )
      begin(to, t);
  }
  if (!position) return;
  if (moving && !quiet && !flight && t > roamAt && t - lastAction < 39000) {
    const other = anchors.find((a) => a.name !== active && a.name !== "end" && a.name !== "verify");
    if (other && Math.abs(other.y - position.y) < innerHeight * 0.75) {
      begin(other, t);
      returnAt = t + 3600;
    }
    roamAt = t + random(9500, 16000);
  }
  const age = t - reaction,
    sleep = moving && t - lastAction > 42000,
    expression = sleep ? "sleep" : age < 1800 ? mood : "idle";
  if (t > blinkAt + 185) blinkAt = t + random(2850, 7300);
  const blink = moving ? Math.sin(Math.PI * clamp((t - blinkAt) / 185)) : 0;
  let bank = 0,
    lift = 0,
    opacity = 1;
  if (flight) {
    const { from, to, span, start } = flight,
      k = clamp((t - start) / span);
    lift = Math.sin(k * Math.PI);
    bank = clamp((to.x - from.x) / 240, -1, 1) * Math.sin(1.15 * k * Math.PI);
    position = flight.sample(k);
    opacity = flight.alpha[Math.round(k * 80)];
    if (k === 1) {
      flight = null;
      position = to;
      opacity = 1;
    }
  }
  flyer.style.opacity = String(opacity);
  let { x, y, s } = position;
  const pulse = moving ? Math.sin(Math.PI * clamp(age / 740)) : 0;
  if (moving && !flight) {
    const amplitude = Math.min(s * 0.032, 8) * (sleep ? 0.25 : quiet ? 0.25 : 1);
    y +=
      amplitude * (Math.sin(t * 0.00187) + 0.26 * Math.cos(t * 0.00312)) -
      pulse * s * (expression === "success" || expression === "approved" ? 0.046 : 0.009);
    x += amplitude * 0.65 * Math.sin(t * 0.00115);
  }
  const track = moving && mouse && !quiet && t - lastAction < 3500;
  const desiredX = track
    ? clamp((mouse.x + scrollX - x) / 290, -1, 1)
    : moving
      ? Math.sin(t * 0.00091) * 0.34
      : 0;
  const desiredY = track
    ? clamp((mouse.y + scrollY - y) / 260, -1, 1)
    : moving
      ? 0.23 * Math.sin(t * 0.0016)
      : 0;
  gazeX = moving ? gazeX + (desiredX - gazeX) * 0.095 : 0;
  gazeY = moving ? gazeY + (desiredY - gazeY) * 0.095 : 0;
  x = clamp(x, s / 2, document.documentElement.clientWidth - s / 2);
  const l = x - s / 2,
    top = y - s / 2;
  flyer.style.transform = "translate3d(" + l + "px," + top + "px,0) scale(" + s / 250 + ")";
  flyer.style.setProperty("--shadow", String(1 - 0.4 * lift));
  flyer.hidden = false;
  flyer.dataset.dock = active;
  flyer.dataset.pose = expression;
  const size =
    s > 185
      ? Math.min(900, Math.max(560, Math.ceil(s * devicePixelRatio)))
      : Math.max(210, Math.round(s * 2));
  if (!flight && Math.abs(canvas.width - size) > 45) {
    canvas.height = canvas.width = size;
    drawn = -Infinity;
  }
  if (
    flight ||
    !moving ||
    t - drawn >= (quiet || sleep ? 62 : 24) ||
    age < 800 ||
    blink ||
    canvas.dataset.dock !== active
  ) {
    actor.draw(moving ? t : 0, { x: gazeX, y: gazeY, bank, lift, blink, mood: expression, pulse });
    canvas.dataset.dock = active;
    drawn = t;
  }
  if (moving) {
    if ((sleep || quiet) && !flight && age > 800 && !blink) {
      clearTimeout(alarm);
      alarm = setTimeout(wake, 60);
    } else wake();
  }
}
setting();
