// Light in the original 800 × 800 art. The source pixels never move.
// Work in source coordinates so the same animation can be exported at full size.
const SIZE = 800;
const LOOP = 6;
const clamp = (x) => Math.max(0, Math.min(1, x));

function envelope(t, start, end) {
  const u = clamp((t - start) / (end - start));
  return Math.sin(Math.PI * u) ** 2;
}

// The green channel separates the lit traces from graphite. On the shield,
// bright neutral pixels also catch the reflection along its chrome bevel.
function materialMask(image, size, chrome) {
  const mask = document.createElement("canvas");
  mask.width = mask.height = size;
  // This is a pixel-analysis surface, separate from the animated display layer.
  const ctx = mask.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, size, size);
  const pixels = ctx.getImageData(0, 0, size, size);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    const green = data[i + 1];
    const lime =
      clamp((green - data[i + 2] - 8) / 96) * clamp((green - 54) / 105);
    const metal = chrome ? 0.11 + 0.89 * clamp((green - 45) / 147) : 0.045;
    data[i + 3] *= Math.max(lime, metal);
  }
  ctx.putImageData(pixels, 0, 0);
  return mask;
}

// Use arc length, not the number of control points, to set travel speed.
function route(points) {
  const legs = [];
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1],
      dx = points[i][0] - x,
      dy = points[i][1] - y;
    const distance = Math.hypot(dx, dy);
    legs.push({ x, y, dx, dy, distance, offset: length });
    length += distance;
  }
  return (draw, t, start, duration) => {
    const progress = (t - start) / duration;
    if (progress < 0 || progress > 1) return;
    const d = length * progress;
    const leg =
      legs.find((l) => l.offset + l.distance >= d) ?? legs[legs.length - 1];
    const u = (d - leg.offset) / leg.distance;
    const gain = clamp(Math.min(progress, 1 - progress) * 7);
    const x = leg.x + u * leg.dx,
      y = leg.y + u * leg.dy;
    draw(x, y, 61, gain * 0.65);
    draw(x, y, 26, gain);
  };
}

const routes = [
  [
    [135, 384],
    [167, 360],
    [211, 340],
    [254, 327],
    [291, 323],
  ],
  [
    [291, 323],
    [354, 351],
    [413, 379],
    [460, 402],
    [515, 426],
  ],
  [
    [515, 426],
    [550, 409],
    [598, 393],
    [632, 385],
    [661, 383],
  ],
  [
    [569, 573],
    [532, 590],
    [478, 607],
    [416, 615],
    [350, 614],
    [285, 602],
    [220, 573],
  ],
  [
    [220, 573],
    [232, 502],
    [243, 440],
    [266, 370],
    [291, 323],
  ],
  [
    [291, 323],
    [343, 300],
    [415, 265],
    [480, 237],
    [519, 215],
    [550, 191],
  ],
  [
    [291, 323],
    [276, 293],
    [262, 256],
    [257, 217],
    [251, 192],
  ],
].map(route);

const transfers = [
  [0, 0.04, 0.69],
  [1, 0.73, 0.95],
  [2, 1.68, 0.65],
  [3, 2.25, 1.19],
  [4, 3.44, 0.85],
  [5, 4.29, 1.17],
  [6, 4.29, 0.65],
];
const nodes = [
  [135, 384, 0.17],
  [291, 323, 0.73],
  [515, 426, 1.68],
  [661, 383, 2.33],
  [569, 573, 2.38],
  [220, 573, 3.44],
  [291, 323, 4.29],
  [550, 191, 5.46],
  [251, 192, 4.94],
];
function network(ctx, glow, t) {
  for (const [path, start, duration] of transfers)
    routes[path](glow, t, start, duration);
  for (const [x, y, arrival] of nodes) {
    const energy = envelope(t, arrival - 0.2, arrival + 0.39);
    glow(x, y, 97, energy * 0.72);
    glow(x - 3, y - 3, 40, energy * 0.98);
  }
}

const circuits = [
  [
    [101, 546],
    [154, 516],
    [154, 502],
    [206, 473],
  ],
  [
    [116, 593],
    [266, 507],
  ],
  [
    [222, 604],
    [321, 547],
  ],
  [
    [159, 287],
    [230, 324],
    [268, 324],
    [307, 346],
  ],
  [
    [228, 250],
    [313, 296],
    [313, 317],
  ],
].flatMap((points) => [
  route(points),
  route(points.map(([x, y]) => [800 - x, y])),
]);

function speed(ctx, glow, t) {
  const beat = t % 3;
  circuits.forEach((path, i) =>
    path(glow, beat, 0.035 + 0.1 * Math.floor(i / 2), 0.82),
  );
  for (let i = 0; i < 4; i++) {
    const energy = envelope(beat, 0.58 + i * 0.12, 1.25 + i * 0.12);
    const x = 242 + i * 37,
      y = 449 + i * 19;
    glow(x, y, 38, energy);
    glow(800 - x, y, 38, energy);
  }
  const charge = envelope(beat, 0.95, 2.43);
  glow(400, 371, 155, charge * 0.96);
  // Illuminate a narrowing band up the existing cone, keeping the tip fixed.
  const rise = clamp((beat - 1.37) / 1.14);
  const beam = envelope(beat, 1.26, 2.72);
  glow(400, 370 - 232 * rise, 95 - 31 * rise, beam);
  glow(400, 142, 58, 0.84 * envelope(beat, 2.23, 2.95));
}

function security(ctx, glow, t) {
  // A studio softbox passes over the curved enamel and metal edges.
  const x = -135 + 1110 * clamp((t - 0.12) / 4.38);
  const reflection = ctx.createLinearGradient(x - 147, 315, x + 147, 434);
  for (const [stop, alpha] of [
    [0, 0],
    [0.22, 0.11],
    [0.42, 0.42],
    [0.49, 0.64],
    [0.58, 0.37],
    [0.8, 0.07],
    [1, 0],
  ]) {
    reflection.addColorStop(stop, "rgba(255,255,247," + alpha + ")");
  }
  ctx.fillStyle = reflection;
  ctx.fillRect(0, 0, SIZE, SIZE);
  // Sloped apertures separate the three original arrows even where their
  // horizontal bounds overlap. No replacement mark is drawn.
  for (let i = 0; i < 3; i++) {
    const energy = envelope(t, 1.6 + i * 0.29, 2.65 + i * 0.29);
    if (!energy) continue;
    const a = 283 + 58 * i;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(a, 318);
    ctx.lineTo(a + 58, 318);
    ctx.lineTo(a + 113, 383);
    ctx.lineTo(a + 58, 446);
    ctx.lineTo(a, 446);
    ctx.lineTo(a + 55, 383);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = "rgba(255,255,225," + energy * 0.88 + ")";
    ctx.fillRect(a, 316, 106, 134);
    ctx.restore();
  }
  glow(400, 384, 182, 0.33 * envelope(t, 1.55, 3.54));
  glow(575, 474, 146, 0.53 * envelope(t, 3.06, 4.34));
  glow(402, 663, 95, 0.5 * envelope(t, 3.82, 5.35));
}

const effects = { network, speed, security };
// Each card samples 560 × 560 pixels. Reuse the original mask when the
// slide was decoded in an idle slot, so a scroll never repeats that scan.
const prepared = new WeakMap();
const layerSize = 560;
export function prepareMask(image) {
  const node = image.closest(".infra-art");
  if (node && !prepared.has(image)) {
    prepared.set(image, materialMask(image, layerSize, node.classList.contains("security")));
  }
}

export function createLightPass(canvas, image, name, size) {
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const mask = (size === layerSize && prepared.get(image)) || materialMask(image, size, name === "security");
  prepared.delete(image);
  ctx.scale(size / SIZE, size / SIZE);
  const kernel = document.createElement("canvas");
  kernel.width = kernel.height = 128;
  const brush = kernel.getContext("2d");
  const light = brush.createRadialGradient(64, 64, 0, 64, 64, 64);
  light.addColorStop(0, "#ffffff");
  light.addColorStop(0.23, "#ffffedee");
  light.addColorStop(0.5, "#f7ffba82");
  light.addColorStop(1, "#c6ff2d00");
  brush.fillStyle = light;
  brush.fillRect(0, 0, 128, 128);
  function glow(x, y, r, gain) {
    if (gain < 0.002) return;
    ctx.globalAlpha = gain;
    ctx.drawImage(kernel, x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
  }
  return (seconds) => {
    ctx.clearRect(0, 0, SIZE, SIZE);
    effects[name](ctx, glow, seconds % LOOP);
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(mask, 0, 0, SIZE, SIZE);
    ctx.globalCompositeOperation = "source-over";
  };
}

// Share the clock across all three cards and skip frames when offscreen.
export function mountLights(gallery, reduced) {
  const passes = new Map();
  const visible = new Set();
  let frame = 0,
    last = 0,
    elapsed = 0,
    disposed = false;
  function paint(now) {
    frame = 0;
    if (disposed || document.hidden || !visible.size || reduced.matches) return;
    if (!last || now - last >= 1000 / 30 - 1) {
      elapsed += last ? Math.min(100, now - last) / 1000 : 0;
      last = now;
      for (const node of visible) passes.get(node)?.draw(elapsed);
    }
    frame = requestAnimationFrame(paint);
  }
  function sync() {
    if (reduced.matches || document.hidden || !visible.size) {
      cancelAnimationFrame(frame);
      frame = last = 0;
    } else if (!frame) frame = requestAnimationFrame(paint);
  }
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    sync();
  });
  for (const node of gallery.querySelectorAll(".infra-art")) {
    const image = node.querySelector("img");
    const name = Object.keys(effects).find((key) =>
      node.classList.contains(key),
    );
    if (!name) continue;
    image
      .decode()
      .then(() => {
        if (disposed) return;
        const layer = document.createElement("canvas");
        layer.setAttribute("aria-hidden", "true");
        const draw = createLightPass(layer, image, name, layerSize);
        passes.set(node, { draw, layer });
        node.append(layer);
        observer.observe(node);
      })
      .catch(() => {
        /* An undecodable image keeps its native fallback. */
      });
  }
  document.addEventListener("visibilitychange", sync);
  reduced.addEventListener("change", sync);
  return () => {
    disposed = true;
    observer.disconnect();
    document.removeEventListener("visibilitychange", sync);
    reduced.removeEventListener("change", sync);
    cancelAnimationFrame(frame);
    for (const { layer } of passes.values()) layer.remove();
  };
}
