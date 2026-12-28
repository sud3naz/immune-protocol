import test from "node:test";
import assert from "node:assert/strict";
import { Pilot } from "../site/pilot.js";
import { Roaming, laneFor } from "../site/roaming.js";

const hero = { x: 640, y: 380, w: 1152, h: 620 };
const slot = { name: "vault", x: 934, y: 380, size: 414, width: 1280, gutter: 64, inward: -1 };
slot.lane = laneFor(slot, slot.width, [], hero);

test("Eyes and body follow opposite corners without entering the headline", () => {
  const r = new Roaming(),
    p = new Pilot();
  p.aim(slot);
  function follow(x, y) {
    p.watch(x, y);
    for (let i = 0; i < 100; i++) {
      p.step(1 / 120);
      p.projected = r.project(slot, p, 0, 805, 1 / 120, false);
      const pos = p.projected;
      assert.ok(pos.x - pos.size / 2 > 651 && pos.y - pos.size / 2 > 70 && pos.y + pos.size / 2 < 690);
    }
    return { ...p.projected, yaw: p.p.yaw, pitch: p.p.pitch };
  }
  const left = follow(10, 5),
    right = follow(1270, 800);
  assert.ok(right.x - left.x > 180 && right.y - left.y > 180);
  assert.ok(left.yaw < 0 && right.yaw > 0 && left.pitch < 0 && right.pitch > 0);
});

test("Scroll follows a clear route, then descends only in the margin", () => {
  const r = new Roaming(),
    p = { ...slot, clock: 1, last: 1, cursor: { x: 0, y: 800, time: 1 } };
  for (let i = 0; i < 2000; i++) {
    const scroll = i < 1000 ? i : 2000 - i;
    p.cursor.y = scroll + 800;
    const { x, y, size } = r.project(slot, p, scroll, 805, 1 / 60, false);
    assert.ok(x - size / 2 > 651 && x + size / 2 < 1280);
    assert.ok(y + size / 2 < 690 || x - size / 2 > 1216);
    if (scroll > 600) assert.ok(x - size / 2 > 1216 && y - scroll > 500);
  }
});

test("Calm mode restores the perch and narrow screens never use a gutter", () => {
  const r = new Roaming(),
    p = { ...slot, clock: 1, last: 1, cursor: { x: 300, y: 420, time: 1 } };
  const narrow = { ...slot, mobile: true, gutter: 20 };
  const a = r.project(narrow, p, 1000, 805, 0.1, false);
  assert.ok(a.y < 690);
  assert.deepEqual(r.project(slot, p, 500, 805, 1 / 60, true), { x: 934, y: 380, size: 414 });
  assert.equal(r.busy, false);
});

test("Header roaming stops short of the neighbouring controls", () => {
  const lane = laneFor({ x: 600, y: 34, size: 54, name: "dock" }, 900, [
    { x: 400, y: 34, w: 180, h: 35 },
    { x: 680, y: 34, w: 70, h: 35 },
  ]);
  assert.ok(lane.left > 490 && lane.right < 645);
});
