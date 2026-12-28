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
    this.focusAt = this.contact = this.reaction = this.woke = this.moved = -100;
    this.glance = [0, 0];
    this.lookingAside = false;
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
    if (to.entry && !still) {
      const { entry } = to;
      const distance = Math.hypot(entry.x - x, entry.y - y);
      this.travel = { ...entry, duration: clamp(0.26 + distance / 1850, 0.26, 0.56) };
      this.wait = entry.fade ? 0 : 0.075;
      this.run = this.clock + this.wait;
      this.moved = this.clock;
      this.dir = Math.sign(x - entry.x);
      this.changeDepth = false;
      this.arc = 0;
      this.span = x - entry.x;
      this.startX = entry.x;
    } else if (!this.to || still) {
      this.travel = null;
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
  // Attention has its own timeline. A new invoice supersedes any unfinished gesture.
  resetAttention() {
    this.mood = this.key = this.cursor = this.over = undefined;
    this.contact = this.reaction = this.focusAt = this.woke = -100;
    this.nextLook = this.clock + random(4, 7);
    this.last = this.clock;
  }
  glanceAtRest() {
    const t = this.clock;
    if (t < this.nextLook || t - this.last > 20 || t - this.reaction < 2.6) return;
    this.focusAt = t;
    this.nextLook = t + random(5.4, 10.8);
    this.lookingAside = !this.lookingAside;
    this.glance = this.lookingAside ? [this.to.inward * 0.64, 0.27] : [0, 0];
  }
  restFor() {
    const t = this.clock;
    if (this.state === "sleep" && this.p.blink > 0.999) return Infinity;
    if (
      this.travel ||
      (this.cursor && t - this.cursor.time < 4.4) ||
      t < 3.3 ||
      t - this.contact < 2.2 ||
      t - this.reaction < 2.9 ||
      t - this.moved < 2.1 ||
      t - this.focusAt < 3.1 ||
      t - this.last < 1.2 ||
      Math.abs(this.springs.scrollFollow?.value || 0) > 0.001 ||
      this.p.blink > 0
    )
      return 0;
    const quiet = t - this.last;
    const rest = this.to.mobile ? 12 : 22;
    if (!this.to.reading && quiet > rest && quiet < rest + 1.1) return 0;
    const nextLook = this.to.name === "vault" && quiet < rest && t < this.nextLook ? this.nextLook : Infinity;
    const change = this.to.reading ? Infinity : this.last + (quiet < rest ? rest : 55);
    return Math.min(this.blinkAt, nextLook, change) - t - 0.025;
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
        Math.hypot(
          this.cursor.x - (this.projected?.x ?? X.value),
          this.cursor.y - (this.projected?.y ?? Y.value),
        ) <
          (this.projected?.size ?? S.value) * 0.47;
    if (near) this.over ??= t;
    else this.over = undefined;
    const hover = near && t - this.over > 0.54 && t - this.over < 3.6;
    const rest = to.reading || quiet > (to.mobile ? 12 : 22),
      sleep = !to.reading && quiet > 55,
      wake = t - this.woke;
    // A single progress parameter keeps the silhouette on the collision-tested path.
    const travel = this.travel;
    this.opacity = 1;
    if (travel) {
      const u = clamp((t - this.run) / travel.duration);
      const progress = u * u * (3 - 2 * u);
      const speed = (6 * u * (1 - u)) / travel.duration;
      for (const [axis, key] of [
        [X, "x"],
        [Y, "y"],
        [S, "size"],
      ]) {
        const delta = to[key] - travel[key];
        axis.value = travel[key] + delta * progress;
        axis.v = speed * delta;
        axis.a = 0;
      }
      if (travel.fade) this.opacity = clamp(u * 2.1);
      if (u === 1) this.travel = null;
    }
    const dx = to.x - X.value,
      dy = to.y - Y.value,
      d = Math.hypot(dx, dy);
    const preparing = t < this.run;
    const charge = preparing ? bump(t - this.moved, this.wait * 1.22) : 0;
    const cap = to.size < 75 ? 456 : 895;
    const speed = Math.hypot(X.v, Y.v);
    const flying = !!travel || speed > 42 || d > 18;
    const moving = flying || speed > 3 || d > 1;
    if (!still && !travel) {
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
    if (!moving && !rest && !still && to.name === "vault") this.glanceAtRest();
    if (!flying && this.shown == null) this.shown = t;
    const beat = t - (this.shown ?? t);
    const home = to.name === "vault";
    const active = !rest && !still && !flying && age < 3;
    const inspecting = active && beat < (to.compare ? 0.76 : 0.36) && (home || to.invoice);
    const held = active && beat < 1.72 && ["held", "error"].includes(this.mood);
    const approved = active && beat < 1.12 && ["approved", "success"].includes(this.mood);
    const think = active && age < 1.6 && this.mood === "thinking";
    const curiosity = active && home && beat < 0.32;
    const greeting = home && t < 0.55 && age > 3;
    let gx = to.inward * (home ? 0.54 : 0.31),
      gy = 0.055;
    if (greeting) gx = 0;
    else if (t - this.focusAt < 1.42 && !rest && age > 2.5) [gx, gy] = this.glance;
    else if (!rest && ((active && beat < 1.85) || (home && age > 3 && t < 2.5))) {
      const aim =
        to.compare && beat < 1.55
          ? to.compare[beat < 0.44 ? 0 : 1]
          : beat > 0.38 && to.next
            ? to.next
            : to.focus;
      if (aim) {
        const dx = aim.x - X.value,
          dy = aim.y - Y.value;
        const distance = Math.max(95, Math.hypot(dx, dy));
        gx = clamp((dx / distance) * 1.25, -0.91, 0.91);
        gy = clamp(dy / distance, -0.66, 0.8);
        if (to.compare && beat < 1.55) {
          // Small vertical accents keep a threshold crossing legible even at mast size.
          gy += (beat < 0.44 ? -1 : 1) * (to.invoice === 2 ? 0.19 : 0.07);
        }
      }
    }
    if (social < 1.45 || (hover && !active) || wake < 0.65) {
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
      if (!travel && to.lane && Math.abs(this.span) > 180) {
        gy += 0.28 * bump(along - 0.32, 0.61);
        gx *= 1 - 0.49 * clamp((along - 0.68) / 0.32);
      }
    }
    // Eyes lead the neck and torso. A verdict or a tap gets a brief priority.
    if (this.cursor && !still && !flying && social > 1.25 && age > 1.5 && wake > 0.5) {
      const weight = clamp((4 - (t - this.cursor.time)) / 1.8);
      const position = this.projected ?? { x: X.value, y: Y.value, size: S.value };
      const dx = this.cursor.x - position.x;
      const dy = this.cursor.y - (position.y - position.size * 0.13);
      const depth = Math.max(90, position.size * 0.54);
      gx += (Math.tanh(dx / depth) * 0.95 - gx) * weight;
      gy += (Math.tanh(dy / depth) * 0.83 - gy) * weight;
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
    const attention = !still && !rest && (hover || social < 1.25 || curiosity || think || inspecting);
    const approach = home && held ? bump(beat - 0.12, 1.45) : 0;
    const delay = to.invoice ? (to.compare ? 0.76 : 0.36) : home ? 0.45 : 0;
    const reacting = beat >= delay && beat < delay + 0.22 && (held || approved);
    const smile = approved && beat >= delay && social > 1.45;
    const nod = smile ? 0.15 * bump(beat - delay, 0.49) : 0.19 * bump(social - 0.075, 0.49);
    const alert = held && beat >= delay && social > 1.45;
    if (!still && t > this.blinkAt + this.duration) {
      const twice = !this.double && !rest && Math.random() < 0.135;
      this.double = twice;
      this.blinkAt = t + (twice ? 0.11 : random(2.8, 7.55));
      this.duration = twice ? 0.13 : random(0.13, 0.215);
    }
    if ((flying || smile || inspecting) && this.blinkAt > t && this.blinkAt < t + 0.2)
      this.blinkAt = t + 0.43;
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
    p.lean = springTo("lean", 0.09 * approach + 0.14 * run + (0.08 * Y.v) / cap - 0.06, 11, 0.69);
    p.bank = springTo("bank", drive * 0.29 + force * 0.185 - 0.092 * this.dir * charge, 13, 0.69);
    p.tilt = springTo(
      "tilt",
      -side * attentionTilt +
        (alert && to.invoice === 3 ? 0.16 : 0) -
        0.14 * see -
        0.32 * p.bank +
        (sleep ? side * 0.12 : 0),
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
    p.reach = springTo(
      "reach",
      wave * 0.22 + approach * 0.23 + (think ? 0.24 : 0) + (alert ? 0.16 : 0),
      13,
      0.73,
    );
    p.wrist = springTo("wrist", 0.19 * p.wave - 0.36 * p.reach - 0.23 * p.drag, 10, 0.68);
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
    // Keep the acting intent separate from the physical flight phase.
    this.behavior = still
      ? "Idle"
      : moving
        ? "Transitioning"
        : rest
          ? "Resting"
          : think
            ? "Thinking"
            : reacting
              ? "Reacting"
              : approach > 0.5
                ? "Approaching"
                : alert
                  ? "Concerned"
                  : smile
                    ? "Satisfied"
                    : curiosity || hover || social < 1.45
                      ? "Curious"
                      : inspecting
                        ? "Inspecting"
                        : active || greeting || t - this.focusAt < 1.42
                          ? "Observing"
                          : "Idle";
    const float = still || moving || rest || age < 3 ? 0 : bump(t - this.focusAt, 2.3);
    this.x =
      X.value +
      springTo("prep", -(this.dir || 0) * charge * 4 + side * (float * 1.5 + approach * (to.reach ?? 0)), 27);
    this.y =
      Y.value +
      springTo(
        "lift",
        charge * 4 -
          lift -
          (greeting && !still ? bump(t, 0.55) * 2 : 0) -
          float * 2.7 +
          (sleep && !still ? 2 : 0) -
          (still ? 0 : bump(wake, 0.74) * 2),
        21,
        0.76,
      );
    this.size = S.value;
  }
}
