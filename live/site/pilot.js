// All angles in radians, distances in CSS pixels, time in seconds.
export const clamp = (x, l = 0, h = 1) => Math.max(l, Math.min(h, x));
const random = (l, h) => l + (h - l) * Math.random();
const bump = (t, d) => (t < 0 || t > d ? 0 : Math.sin((Math.PI * t) / d) ** 2);
const axis = (value) => ({ value, v: 0, a: 0 });
function spring(q, goal, w, z, h) {
  q.v += ((goal - q.value) * w * w - 2 * z * w * q.v) * h;
  q.value += q.v * h;
  return q.value;
}
// Velocity steering with a braking envelope and a finite rate of thrust change.
function steer(q, g, cap, h) {
  const e = g - q.value,
    A = cap * 5.4,
    B = cap * 3.05,
    J = cap * 122;
  const desired = Math.sign(e) * Math.min(cap, Math.sqrt(2 * B * Math.abs(e)), 7.8 * Math.abs(e));
  const a = clamp(30 * (desired - q.v), -A, A);
  q.a += clamp(a - q.a, -J * h, J * h);
  const dv = q.a * h;
  q.value += (q.v + dv * 0.5) * h;
  q.v += dv;
}
export class Pilot {
  constructor() {
    this.dir = 0;
    this.run = -1;
    this.clock = 0;
    this.last = 0;
    this.p = {};
    this.springs = {};
    this.nextLook = 3.8;
    this.blinkAt = random(2.3, 5.2);
    this.duration = 0.153;
    this.focusAt = this.contact = this.reaction = this.woke = this.moved = this.scrollAt = -100;
    this.glance = [0, 0];
    this.history = [];
    this.expression = "idle";
  }
  engage() {
    if (this.clock - this.last > 54) this.woke = this.clock;
    this.last = this.clock;
  }
  watch(x, y) {
    this.engage();
    this.cursor = { x, y, time: this.clock };
  }
  respond(mood, key) {
    this.engage();
    if (this.key === key && this.clock - this.reaction < 1.95) return;
    this.key = key;
    this.reaction = this.clock;
    this.mood = mood;
    this.shown = null;
  }
  tap() {
    this.engage();
    this.wave = this.clock - this.contact < 1.65 && !this.wave;
    this.blinkAt = Math.max(this.blinkAt, this.clock + 1.18);
    this.contact = this.clock;
  }
  aim(to, still = false) {
    if (!to) return;
    const { x, y, size } = to;
    if (!this.to || still) {
      this.X = axis(x);
      this.Y = axis(y);
      this.S = axis(size);
      this.springs = {};
      this.wait = 0;
      this.run = -1;
      this.changeDepth = false;
      this.arc = 0;
      this.dir = 0;
      this.moved = -100;
    } else if (Math.hypot(x - this.to.x, y - this.to.y) > 1 || size !== this.to.size) {
      const dx = x - this.X.value,
        dy = y - this.Y.value,
        d = Math.hypot(dx, dy);
      const speed = Math.hypot(this.X.v, this.Y.v);
      this.wait = d > 45 && speed < 40 ? clamp(0.078 + d * 0.00018, 0.09, 0.236) : 0;
      this.run = this.clock + this.wait;
      this.dir = Math.sign(dx);
      this.changeDepth = this.to.name === "vault" && to.name !== "vault" && d > 110;
      this.depthStart = this.S.value;
      this.distance = d;
      this.startX = this.X.value;
      this.span = dx;
      this.arc = to.lane && this.to.lane === to.lane ? Math.min(to.size * 0.182, Math.abs(dx) * 0.072) : 0;
      this.moved = this.clock;
      this.nextLook = this.clock + random(3.3, 6.7);
    }
    this.to = to;
  }
  glanceAtRest() {
    const t = this.clock;
    if (t < this.nextLook) return;
    const quiet = t - this.last > 24;
    const actions = quiet ? ["still", "low", "front"] : ["still", "read", "front", "ear", "low", "edge"];
    const options = actions.filter((a) => !this.history.includes(a));
    const action = options[Math.floor(Math.random() * options.length)] || "still";
    this.history = [action, this.history[0]];
    this.focusAt = t;
    this.nextLook = t + random(quiet ? 7 : 3.2, quiet ? 15 : 8.5);
    const s = this.to.inward;
    this.glance = {
      still: [0, 0],
      front: [0, 0],
      low: [s * 0.24, 0.46],
      edge: [-s * 0.47, -0.25],
      ear: [s * 0.5, -0.38],
      read: [s * 0.58, 0.36],
    }[action];
  }
  step(h, still = false) {
    this.clock += h;
    const t = this.clock,
      to = this.to,
      { X, Y, S } = this,
      age = t - this.reaction,
      quiet = t - this.last;
    const social = t - this.contact,
      near =
        this.cursor &&
        Math.hypot(this.cursor.x - X.value, this.cursor.y - Y.value - (this.scrollOffset || 0)) <
          S.value * 0.47;
    if (near) this.over ??= t;
    else this.over = undefined;
    const hover = near && t - this.over > 0.54 && t - this.over < 3.6;
    const rest = quiet > 29,
      sleep = quiet > 55,
      wake = t - this.woke;
    const dx = to.x - X.value,
      dy = to.y - Y.value,
      d = Math.hypot(dx, dy);
    const preparing = t < this.run;
    const charge = preparing ? bump(t - this.moved, this.wait * 1.22) : 0;
    const cap = to.size < 75 ? 456 : 895;
    const speed = Math.hypot(X.v, Y.v);
    const flying = speed > 42 || d > 18;
    const moving = flying || speed > 3 || d > 1;
    if (!still) {
      if (!preparing) {
        steer(X, to.x, cap, h);
        steer(Y, to.y, Math.min(935, cap), h);
      }
      if (!preparing) {
        let depth = to.viewSize ?? to.size;
        if (this.changeDepth) {
          const u = clamp(1 - d / this.distance);
          depth = this.depthStart + (depth - this.depthStart) * u * u * (3 - 2 * u);
        }
        spring(S, depth, this.changeDepth ? 28 : 15, 1, h);
      }
    }
    const along = this.span ? clamp((X.value - this.startX) / this.span) : 0;
    const lift = (this.arc || 0) * Math.sin(Math.PI * along) * (1 + 0.19 * Math.cos(Math.PI * along));
    const run = clamp(speed / cap),
      drive = clamp(X.v / cap, -1, 1),
      force = clamp(X.a / (5 * cap), -1, 1);
    if (this.wasFlying && !flying) this.arrived = t;
    this.wasFlying = flying;
    this.state = preparing
      ? "orient"
      : flying
        ? X.a * X.v + Y.a * Y.v < -50000
          ? "brake"
          : "cruise"
        : moving || t - this.arrived < 0.5
          ? "settle"
          : sleep
            ? "sleep"
            : wake < 0.85
              ? "wake"
              : rest
                ? "rest"
                : hover
                  ? "curious"
                  : "observe";
    if (!moving && !sleep && !still) this.glanceAtRest();
    const recent = this.cursor && t - this.cursor.time < 2.4;
    if (!flying && this.shown == null) this.shown = t;
    const beat = t - (this.shown ?? t);
    const held = beat < 1.54 && ["held", "error"].includes(this.mood);
    const approved = beat < 1.01 && ["approved", "success"].includes(this.mood);
    const think = age < 1.6 && this.mood === "thinking";
    let gx = to.inward * (to.name === "vault" ? 0.71 : 0.48),
      gy = 0.055;
    const curiosity = this.history[0] === "ear" && t - this.focusAt < 1.32;
    if (t - this.focusAt < 1.76 && !rest) [gx, gy] = this.glance;
    if (recent && !sleep) {
      gx = Math.tanh((this.cursor.x - X.value) / (S.value * 0.95 + 60));
      gy = Math.tanh((this.cursor.y - Y.value - (this.scrollOffset || 0)) / (S.value * 0.99 + 60));
    }
    if (((beat < 1.48 && age < 4) || (to.name === "reading" && !rest)) && to.focus) {
      const aim =
        held && to.compare?.[0] && to.compare[1]
          ? to.compare[beat > 0.61 ? 1 : 0]
          : beat > 0.34 && to.next
            ? to.next
            : to.focus;
      gx = Math.tanh((aim.x - X.value) / 145);
      gy = Math.tanh((aim.y - Y.value) / 148);
    }
    if (social < 1.45 || hover || wake < 0.65) {
      gx = 0;
      gy = 0;
    }
    if (sleep) {
      gx = 0.05 * to.inward;
      gy = 0.5;
    }
    if (flying) {
      gx = clamp((dx / Math.max(55, d)) * 1.32, -1, 1);
      gy = clamp(dy / Math.max(60, d), -0.82, 0.82);
      // Break the held profile with a glance down at the approaching berth.
      if (to.lane && Math.abs(this.span) > 180) {
        gy += 0.28 * bump(along - 0.32, 0.61);
        gx *= 1 - 0.49 * clamp((along - 0.68) / 0.32);
      }
    }
    if (still) {
      gx = to.inward * 0.53;
      gy = 0;
    }
    const side = to.inward;
    const springTo = (name, goal, w, z = 0.86) => {
      const q = (this.springs[name] ??= axis(goal));
      return still ? goal : spring(q, goal, w, z, h);
    };
    // Follow the rail's vertical motion without displacing the body into the controls.
    const scrollFollow = springTo("scrollFollow", still ? 0 : this.scrollSpeed || 0, 13, 0.68);
    const eyes = springTo("eyes", gx, 55, 0.95),
      vertical = springTo("vertical", gy, 48, 0.94);
    const see = springTo("see", eyes, 17),
      follow = springTo("follow", see, 11, 0.79);
    const attention = !still && (hover || social < 1.25 || curiosity || think);
    const smile = approved && !flying && !still && !sleep && social > 1.45;
    const nod = smile ? 0.173 * bump(beat - 0.1, 0.52) : 0.19 * bump(social - 0.075, 0.49);
    const alert = held && social > 1.45 && !flying && !still;
    if (!still && t > this.blinkAt + this.duration) {
      const twice = !this.double && !rest && Math.random() < 0.135;
      this.double = twice;
      this.blinkAt = t + (twice ? 0.11 : random(2.8, 7.55));
      this.duration = twice ? 0.13 : random(0.13, 0.215);
    }
    if ((flying || smile) && this.blinkAt > t && this.blinkAt < t + 0.2) this.blinkAt = t + 0.43;
    const shut = clamp((t - this.blinkAt) / this.duration);
    const blink = shut < 0.38 ? shut / 0.38 : 1 - (shut - 0.38) / 0.62;
    const wave = this.wave && !still ? bump(social - 0.08, 0.88) : 0;
    const attentionTilt = social < 0.54 ? 0 : attention && !flying ? -0.13 : 0.036;
    const p = this.p;
    p.side = side;
    p.turn = follow * (0.19 + 0.27 * run);
    p.yaw = springTo("yaw", 0.58 * see - 0.14 * follow, 19, 0.88);
    p.pitch = springTo(
      "pitch",
      0.32 * vertical + nod - 0.14 * scrollFollow + (sleep ? 0.19 : 0) - 0.17 * bump(wake, 0.57),
      17,
      0.7,
    );
    p.lean = springTo("lean", 0.14 * run + (0.08 * Y.v) / cap - 0.06, 11, 0.69);
    p.bank = springTo("bank", drive * 0.29 + force * 0.185 - 0.092 * this.dir * charge, 13, 0.69);
    p.tilt = springTo(
      "tilt",
      -side * attentionTilt - 0.14 * see - 0.32 * p.bank + (sleep ? side * 0.12 : 0),
      14,
      0.76,
    );
    p.ears = springTo("ears", 0.27 * bump(social, 0.48) + (sleep ? 0.28 : attention ? 0.13 : 0), 21, 0.55);
    p.spread = springTo(
      "spread",
      0.18 * run + 0.17 * scrollFollow + (alert ? 0.18 : 0) + (smile ? 0.16 : 0) - (rest ? 0.16 : 0),
      12,
      0.76,
    );
    p.drag = springTo("drag", -0.21 * drive - 0.21 * force, 8.8, 0.61);
    p.wave = springTo("wave", wave * 1.53 + 0.2 * bump(social - 0.32, 0.28), 19, 0.75);
    p.reach = springTo("reach", wave * 0.22 + (think ? 0.36 : 0) + (alert ? 0.16 : 0), 13, 0.73);
    p.blink = still ? 0 : clamp(Math.max(blink, springTo("sleep", sleep ? 1 : 0, 10, 1)));
    p.smile = clamp(springTo("happy", +smile, 19));
    p.alert = clamp(springTo("alarm", +alert, 17));
    p.think = clamp(springTo("inspect", !still && attention && !flying ? 1 : 0, 16));
    p.x = eyes - 0.62 * see;
    p.y = vertical * 0.79;
    p.power = springTo("motor", 0.57 + 0.29 * run + 0.18 * charge + (sleep ? -0.37 : 0), 14);
    this.expression = still
      ? "idle"
      : sleep
        ? "sleep"
        : social < 1.45
          ? this.wave
            ? "wave"
            : "contact"
          : alert
            ? this.mood
            : smile
              ? this.mood
              : attention
                ? "thinking"
                : "idle";
    const float =
      still || moving || rest ? 0 : bump(t - this.focusAt, 2.3) * (this.history[0] === "still" ? 0 : 1);
    this.x = X.value + springTo("prep", -(this.dir || 0) * charge * 4 + side * float * 1.8, 27);
    this.y =
      Y.value +
      springTo(
        "lift",
        charge * 4 -
          lift -
          (smile ? bump(beat, 0.62) * 4 : 0) -
          float * 2.7 +
          (sleep ? 4 : 0) -
          bump(wake, 0.74) * 5,
        21,
        0.76,
      );
    this.size = S.value;
  }
}
