// A flight lane includes the entire canvas, not just Pip's face. Keep the sweep
// inside a convex area, even if the mouse reverses direction halfway through.
const bound = (x, a, b) => Math.max(a, Math.min(x, b));
const mix = (a, b, t) => a + (b - a) * t;
const unit = (x) => bound(x, 0, 1);
const ease = (t) => t * t * (3 - 2 * t);

export function laneFor(slot, width, obstacles, hero) {
  if (slot.name === "vault") {
    if (!hero) return;
    return {
      left: slot.mobile ? hero.x - hero.w / 2 : slot.x - hero.w * 0.245 + 8,
      right: hero.x + hero.w / 2,
      top: slot.mobile ? slot.y - slot.size / 1.88 - 17 : hero.y - hero.h / 2 + 12,
      bottom: hero.y + hero.h / 2 - 16,
    };
  }
  // In the mast and simulator title, expand only as far as the first
  // neighbouring control. Other rows never enter this strip.
  const half = slot.size / 2 + 1;
  let left = Math.max(8, slot.x - (slot.reading ? 105 : 215));
  let right = Math.min(width - 8, slot.x + 110);
  for (const item of obstacles) {
    if (Math.abs(item.y - slot.y) > item.h / 2 + half + 4) continue;
    if (item.x < slot.x) left = Math.max(left, item.x + item.w / 2 + 6);
    else right = Math.min(right, item.x - item.w / 2 - 6);
  }
  if (right - left < slot.size) return;
  return { left, right, top: slot.y - half, bottom: slot.y + half };
}

// Move to the page margin as the original perch scrolls away. The first
// part of the trip stays inside the lane. Only then can Pip descend.
export function marginProgress(goal, scroll) {
  const hero = goal.name === "vault";
  const start = hero ? goal.y - goal.size * 0.72 : Math.max(0, goal.y - goal.size);
  return ease(unit((scroll - start) / (hero ? goal.size * 0.9 : goal.size + 38)));
}

export class Roaming {
  reset() {
    this.dx = this.dy = this.zoom = this.edgeY = this.bank = 0;
  }
  constructor() {
    this.reset();
  }
  project(goal, pilot, scroll, height, dt, calm) {
    const { lane, width, gutter } = goal;
    const home = goal.name === "vault";
    const active = !calm && !pilot.travel && lane;
    const p = { x: pilot.x, y: pilot.y, size: pilot.size };
    this.busy = false;
    if (!active) {
      this.reset();
      return p;
    }
    const t = pilot.clock;
    const cursor = pilot.cursor;
    const interest = cursor ? unit((4 - (t - cursor.time)) / 1.8) : 0;
    const idle = home ? unit((20 - (t - pilot.last)) / 4) : 0;
    const strength = Math.max(interest, idle);
    const travel = gutter >= 50 && !goal.mobile ? marginProgress(goal, scroll) : 0;
    // Preserve the full-size greeting. Later, lean into the pointer and
    // alternate short glides with longer, nearly still stretches.
    const drift = idle * ease(unit((t - 0.65) / 2.2));
    const factor = 1 - Math.exp(-dt * (interest ? 5.4 : 2.9));
    const u = interest ? unit(cursor.x / width) : 0.5;
    const v = interest ? unit((cursor.y - scroll) / height) : 0.5;
    const x = mix(0.5 + drift * 0.37 * Math.sin(t * 0.89), u, interest);
    const y = mix(0.5 + drift * 0.32 * Math.sin(t * 1.28 + 1), v, interest);
    const shrink = home ? Math.max(interest * 0.29, drift * 0.1) : 0;
    this.zoom = mix(this.zoom, shrink, factor);
    const s = Math.min(p.size * (1 - this.zoom), lane.right - lane.left, lane.bottom - lane.top);
    const half = s / 2;
    const tx = (mix(lane.left + half, lane.right - half, x) - goal.x) * strength;
    const ty = (mix(lane.top + half, lane.bottom - half, y) - goal.y) * strength;
    const lastX = this.dx;
    this.dx = mix(lastX, tx, factor);
    this.dy = mix(this.dy, ty, factor);
    this.bank = mix(this.bank, bound((this.dx - lastX) / (Math.max(dt, 0.001) * 2000), -0.15, 0.15), factor);
    p.x = bound(p.x + this.dx, lane.left + half, lane.right - half);
    p.y = bound(p.y + this.dy, lane.top + half, lane.bottom - half);
    p.size = s;
    if (travel) {
      const small = Math.min(88, gutter - 14);
      const edgeX = width - gutter / 2;
      const edgeY = height * mix(0.48, 0.15 + v * 0.7, interest);
      const follow = 1 - Math.exp(-dt * 5.4);
      this.edgeY = this.edgeY ? mix(this.edgeY, edgeY, follow) : edgeY;
      // Crossing from the mast to the margin happens above the content.
      // The rail has to pass the network indicator, so fade out at the
      // mast instead of sweeping over it.
      if (!home) {
        if (travel < 0.5) {
          p.opacity = 1 - 2 * travel;
          return p;
        }
        p.opacity = 2 * travel - 1;
      }
      const across = home ? ease(unit(travel * 2)) : 1;
      const down = home ? ease(unit((travel - 0.5) / 0.5)) : 1;
      p.x = mix(p.x, edgeX, across);
      p.size = mix(s, small, across);
      // First shrink in place, then descend completely outside the content.
      p.y = mix(mix(p.y, goal.y, across), scroll + this.edgeY, down);
      this.busy = Math.abs(this.edgeY - edgeY) > 0.5;
    }
    this.busy ||=
      (home && idle > 0 && travel < 1) ||
      Math.abs(this.dx - tx) + Math.abs(this.dy - ty) + Math.abs(this.bank) * 100 > 0.2;
    return p;
  }
}
