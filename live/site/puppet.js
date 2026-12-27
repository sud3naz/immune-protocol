// All landmarks are in the original 900 px texture's coordinate system.
const texture = new Image();
texture.src = new URL("./pip.webp", import.meta.url).href;

function surface(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d");
}

const eyes = [
  { x: 273, y: 334, angle: 0.218, side: -1 },
  { x: 462.5, y: 375, angle: 0.235, side: 1 },
];

// Feather out the baked light, including its falloff. Stop short of the
// hard reflections above the eyes and preserve the visor's warm left edge.
function cleanVisor(g) {
  const patch = surface(160, 224);
  const pixels = patch.createImageData(160, 224);
  for (const { x, y, angle, side } of eyes) {
    // Blend from the lit glass at upper left to the darker lower edge.
    // A shorter feather above the eyes protects the reflected window.
    for (let j = 0; j < 224; j++) {
      const v = j - 112;
      const end = v < 0 ? 54 : 70;
      const dy = Math.max(0, Math.abs(v) - 41) / end;
      for (let i = 0; i < 160; i++) {
        const u = i - 80;
        const d = Math.sqrt((u / 78) ** 2 + dy * dy);
        const f = Math.min(1, Math.max(0, (1 - d) * 2.1));
        const warm =
          side < 0 ? Math.max(0, 0.53 - u / 170 - v / 205) : Math.max(0, 0.12 + v / 560 + u / 1000);
        const k = 4 * (j * 160 + i);
        pixels.data[k] = 21 + 21 * warm;
        pixels.data[k + 1] = 17 + 13 * warm;
        pixels.data[k + 2] = 16 + 9 * warm;
        pixels.data[k + 3] = 255 * f * f * (3 - 2 * f);
      }
    }
    patch.putImageData(pixels, 0, 0);
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.drawImage(patch.canvas, -80, -112);
    g.restore();
  }
}

function makeRig() {
  function cut(x, y, w, h, outline, detail) {
    const g = surface(w, h);
    g.translate(-x, -y);
    g.save();
    g.clip(new Path2D(outline));
    g.drawImage(texture, 0, 0);
    g.restore();
    if (detail) detail(g);
    return { image: g.canvas, x, y, w, h };
  }
  const head = cut(94, 0, 706, 580, "M94 0H800V580H530 L480 569 Q404 561 347 548 H94Z", cleanVisor);
  const left = cut(
    154,
    548,
    166,
    224,
    "M154 548H316L314 589 Q318 604 307 633 Q296 664 277 650 L271 678 271 772H154Z",
  );
  const right = cut(487, 579, 146, 225, "M487 579H633V804H514L518 688 Q526 632 497 598 L490 592Z");
  const body = cut(
    265,
    502,
    261,
    339,
    "M310 574L340 556 L355 551 Q409 564 470 570 L472 582 C503 592 523 636 519 666 L515 692 515 841H271V694L279 652 Q306 656 314 589Z",
    (g) => {
      // Extend the telescoping neck behind the original collar. The two
      // dark shoulder sockets fill the occluded sides as the arms swing.
      g.globalCompositeOperation = "destination-over";
      const metal = g.createLinearGradient(352, 0, 471, 0);
      metal.addColorStop(0, "#1b100e");
      metal.addColorStop(0.12, "#854720");
      metal.addColorStop(0.21, "#261711");
      metal.addColorStop(0.44, "#0c0808");
      metal.addColorStop(0.78, "#332928");
      metal.addColorStop(1, "#0e0909");
      const rim = new Path2D("M355 539 Q409 555 472 557");
      g.strokeStyle = "#100b09";
      g.lineWidth = 3;
      g.stroke(rim);
      g.strokeStyle = "#693e28";
      g.lineWidth = 1;
      g.stroke(new Path2D("M355 541 Q409 557 472 559"));
      g.fillStyle = metal;
      g.fill(new Path2D("M361 505L477 519 465 594 349 581Z"));
      g.fillStyle = "#1a100e";
      g.fill(new Path2D("M324 576Q276 595 282 653Q298 680 339 616Z M491 601Q524 596 525 652L510 685Z"));
    },
  );
  // Scale the falloff with the current expression. A diffuse light map
  // avoids ghost capsules when the eyes flatten into arcs.
  const bloom = surface(180, 180);
  const light = bloom.createRadialGradient(90, 90, 0, 90, 90, 90);
  light.addColorStop(0, "#ffbc75a8");
  light.addColorStop(0.22, "#ffb26656");
  light.addColorStop(0.38, "#ffad5e22");
  light.addColorStop(0.68, "#ffac5908");
  light.addColorStop(1, "#ffac5900");
  bloom.fillStyle = light;
  bloom.fillRect(0, 0, 180, 180);
  return { head, body, left, right, glow: bloom.canvas };
}

// Prefilter small versions once. Directly sampling the full texture at
// dock sizes makes thin panel lines shimmer as the character rotates.
function smaller(layer) {
  const { image, x, y, w, h } = layer;
  const g = surface(Math.ceil(image.width / 2), Math.ceil(image.height / 2));
  g.drawImage(image, 0, 0, g.canvas.width, g.canvas.height);
  return { image: g.canvas, x, y, w, h };
}

const levels = [];
function getRig(size) {
  if (!levels.length) levels.push(makeRig());
  const level = size < 170 ? 3 : size < 340 ? 2 : size < 620 ? 1 : 0;
  while (levels.length <= level) {
    const { head, body, left, right, glow } = levels[levels.length - 1];
    levels.push({
      head: smaller(head),
      body: smaller(body),
      left: smaller(left),
      right: smaller(right),
      glow,
    });
  }
  return levels[level];
}

function part(g, layer, x, y, rotation) {
  g.save();
  g.translate(x, y);
  g.rotate(rotation);
  g.drawImage(layer.image, layer.x - x, layer.y - y, layer.w, layer.h);
  g.restore();
}

function face(g, glow, t, x, y, blink, mood, pulse) {
  const sleep = mood === "sleep";
  const happy = mood === "approved" || mood === "success";
  const thinking = mood === "thinking";
  const closed = sleep ? 1 : blink;
  const open = 1 - closed;
  const emphasis = mood === "success" ? 1 : 0.75;
  for (const eye of eyes) {
    const s = eye.side;
    let height = 122,
      width = 41,
      arch = 0,
      cant = 0,
      offset = 0;
    if (happy) {
      arch = -(22 + pulse * 6) * emphasis;
      width = 72 + 7 * pulse;
      height = 24;
    } else if (thinking) {
      height = s < 0 ? 83 : 114;
      offset = s * -9 - 5;
      cant = -0.08;
    } else if (mood === "held") {
      height += 10 * pulse;
      width += 6 + 4 * pulse;
    } else if (mood === "error") {
      height = 74 - 12 * pulse;
      width = 35;
      cant = s * 0.5;
      offset = 5;
    }
    const h = height * open + 13 * closed;
    const w = width * open + 56 * closed;
    const curve = arch * open + (sleep ? 10 : 4) * closed;
    const dx = 35 * x + (thinking ? 6 * Math.sin(2.7 * t) : 0);
    const dy = 25 * y + offset * open + closed * 9;
    g.save();
    g.translate(eye.x, eye.y);
    g.rotate(eye.angle);
    g.translate(dx, dy);
    g.rotate(cant * open);
    const glowW = 100 + w * 2 + pulse * 12;
    const glowH = 78 + 1.95 * h + Math.abs(curve) + pulse * 12;
    g.globalAlpha = (sleep ? 0.16 : 0.36 + 0.64 * open) * (happy ? 0.7 : 1);
    g.drawImage(glow, -glowW / 2, -glowH / 2, glowW, glowH);
    g.globalAlpha = sleep ? 0.66 : 1;
    g.beginPath();
    if (w <= h) {
      g.roundRect(-w / 2, -h / 2, w, h, w / 2);
      g.fillStyle = "#fdfae6";
      g.fill();
    } else {
      const a = (w - h) / 2;
      g.strokeStyle = "#fdfae6";
      g.lineCap = "round";
      g.lineWidth = h;
      g.moveTo(-a, -curve / 2);
      g.quadraticCurveTo(0, 1.5 * curve, a, -curve / 2);
      g.stroke();
    }
    g.restore();
  }
}

export function createPip(canvas) {
  const g = canvas.getContext("2d", { alpha: true });
  let pending;
  if (!texture.complete) {
    texture.addEventListener(
      "load",
      () => {
        if (pending) draw(...pending);
      },
      { once: true },
    );
  }

  function draw(timeMs, inputs = {}) {
    if (!texture.complete || !texture.naturalWidth) {
      pending = [timeMs, inputs];
      return;
    }
    pending = null;
    const { head, body, left, right, glow } = getRig(canvas.width);
    const { x = 0, y = 0, bank = 0, lift = 0, blink = 0, mood = "idle", pulse = 0 } = inputs;
    const t = timeMs * 0.001;
    const rest = mood === "sleep";
    const breath = Math.sin(t * (rest ? 1.45 : 2.1));
    const sway = Math.sin(t * 1.54);
    const wave = Math.sin(t * 2.1 - 0.7);
    const cheer = mood === "success" ? 1 : mood === "approved" ? 0.48 : 0;
    const tilt = mood === "thinking" ? -0.12 : rest ? 0.055 : 0;
    const shake = mood === "error" ? Math.sin(t * 30) * pulse : 0;
    const roll = 0.105 * bank + 0.014 * sway;
    const nod = 0.059 * bank + 0.04 * x + tilt + 0.016 * wave + 0.043 * shake;
    const rise = 8 * y - 8 * lift - 3 * breath + (rest ? 12 : -pulse * (4 + 3 * cheer));
    const spread =
      0.06 * wave +
      0.12 * lift +
      0.07 * pulse +
      cheer * (0.22 + 0.38 * pulse) +
      (mood === "held" ? 0.3 + 0.1 * pulse : 0) -
      (rest ? 0.09 : 0);

    g.save();
    g.setTransform(canvas.width / 900, 0, 0, canvas.height / 900, 0, 0);
    g.clearRect(0, 0, 900, 900);
    // Project the two rounded ear tips about the collar and leave a
    // little room for antialiasing, including on downsampled layers.
    const turn = 13 * x + 7 * shake;
    const width = 1 - 0.028 * Math.abs(x);
    const collarY = 568 + turn * Math.sin(roll) + (rise - 8) * Math.cos(roll);
    const sin = width * Math.sin(roll + nod);
    const cos = Math.cos(roll + nod);
    const leftTip = collarY - 92 * sin - 528 * cos - 26;
    const rightTip = collarY + 269 * sin - 474 * cos - 27;
    const margin = Math.max(6, 9 - Math.min(leftTip, rightTip));
    g.translate(410, 568 + margin);
    g.rotate(roll);
    g.translate(-410, -568);
    part(g, right, 520, 630, -spread - bank * 0.18 - 0.028 * sway);
    g.drawImage(body.image, body.x, body.y, body.w, body.h);
    part(g, left, 292, 610, spread - bank * 0.18 + 0.026 * sway);

    // Tilt about the collar. Keep the jaw registered to the neck as the
    // visor turns, with slight foreshortening away from the camera.
    g.translate(410 + turn, 560 + rise);
    g.rotate(nod);
    g.scale(width, 1);
    g.translate(-410, -560);
    g.drawImage(head.image, head.x, head.y, head.w, head.h);
    face(g, glow, t, x, y, blink, mood, pulse);
    g.restore();
  }
  return { draw };
}
