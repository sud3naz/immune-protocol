// Canvas fallback for browsers without WebGL2. Six expression / pitch rows
// projected from the live rigid model at nine different viewing angles.
export async function createPip(canvas) {
  const g = canvas.getContext("2d"),
    atlas = new Image();
  atlas.src = new URL("./pip-angles.webp", import.meta.url);
  await atlas.decode();
  canvas.width = canvas.height = 320;
  let angle = 4,
    previous;
  return {
    draw(p) {
      const next = Math.max(0, Math.min(8, 4 + (p.yaw + p.turn) / 0.22));
      if (Math.abs(angle - next) > 0.57) angle = Math.round(next);
      const row =
        p.blink > 0.51
          ? 1
          : p.smile > 0.45
            ? 2
            : p.alert > 0.5
              ? 3
              : p.pitch > 0.15
                ? 4
                : p.pitch < -0.14
                  ? 5
                  : 0;
      // The atlas is discrete. Skip identical projected poses between angle changes.
      const roll = Math.round((0.62 * p.bank + 0.5 * p.tilt + (angle - 4) * 0.015) * 500);
      const frame = (row * 9 + angle) * 10000 + roll;
      if (previous === frame) return;
      previous = frame;
      g.clearRect(0, 0, 320, 320);
      g.save();
      g.translate(160, 160);
      g.rotate(roll / 500);
      g.drawImage(atlas, 256 * angle, 256 * row, 256, 256, -156, -156, 312, 312);
      g.restore();
    },
  };
}
