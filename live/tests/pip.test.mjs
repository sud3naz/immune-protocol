import test from "node:test";
import assert from "node:assert/strict";
import { Pilot } from "../site/pilot.js";

const dock = (x) => ({ x, y: 410, size: 94, inward: x > 700 ? -1 : 1, lane: "trace" });
function start() {
  const p = new Pilot();
  p.aim(dock(1157));
  p.step(1 / 120);
  return p;
}
function run(p, seconds) {
  for (let i = 0; i < Math.round(seconds * 120); i++) {
    p.step(1 / 120);
    assert.ok(Object.values(p.p).every(Number.isFinite));
  }
}

test("Pip looks before liftoff, follows an arc and stays full size", () => {
  const p = start();
  p.aim(dock(283));
  run(p, 0.17);
  assert.equal(p.X.value, 1157);
  assert.ok(p.p.yaw < -0.15);
  run(p, 0.62);
  assert.ok(p.y < 401);
  assert.equal(p.size, 94);
  run(p, 1.3);
  assert.ok(Math.abs(p.x - 283) < 0.2);
});
test("A mid-flight reversal preserves velocity, position and scale", () => {
  const p = start();
  p.aim(dock(283));
  run(p, 0.62);
  const x = p.x;
  const velocity = p.X.v;
  p.aim(dock(1157));
  assert.equal(p.X.v, velocity);
  run(p, 0.07);
  assert.ok(p.x < x);
  run(p, 1.5);
  assert.ok(Math.abs(p.x - 1157) < 0.2);
  assert.equal(p.size, 94);
});
test("Arrival sets the reaction clock even on the longest invoice flight", () => {
  const p = start();
  p.respond("approved", "routine");
  p.aim(dock(283));
  run(p, 1.88);
  assert.equal(p.expression, "approved");
  assert.ok(p.p.smile > 0.9);
  p.respond("held", "changed");
  run(p, 0.4);
  assert.equal(p.expression, "held");
  assert.ok(p.p.smile < 0.05);
});
test("No unprompted patrol during reading, quiet sleep and wake on input", () => {
  const p = start();
  run(p, 32);
  assert.equal(p.state, "rest");
  run(p, 150);
  assert.equal(p.state, "sleep");
  assert.equal(p.X.value, 1157);
  p.watch(100, 160);
  run(p, 0.22);
  assert.equal(p.state, "wake");
  assert.ok(p.p.blink < 0.6);
});
test("Calm mode stops in-flight motion immediately", () => {
  const p = start();
  p.aim(dock(283));
  run(p, 0.6);
  p.aim(dock(283), true);
  p.step(1 / 120, true);
  assert.deepEqual([p.x, p.y, p.size, p.p.bank, p.p.blink], [283, 410, 94, 0, 0]);
});
test("Vertical scroll gives the head and arms a short follow-through without moving the dock", () => {
  const p = start();
  run(p, 1);
  const { pitch, spread } = p.p;
  p.scrollSpeed = 1;
  run(p, 0.28);
  p.scrollSpeed = 0;
  run(p, 0.05);
  assert.ok(p.p.pitch < pitch - 0.08 && p.p.spread > spread + 0.1);
  run(p, 1);
  assert.ok(Math.abs(p.p.pitch - pitch) < 0.01 && Math.abs(p.p.spread - spread) < 0.01);
  assert.equal(p.X.value, 1157);
  assert.equal(p.Y.value, 410);
});
