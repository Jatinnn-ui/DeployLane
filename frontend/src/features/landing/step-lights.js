// All coordinates follow the four original 800 × 800 illustrations.
const size = 800;
const loop = 6;
const highlightGain = 1.22;
const clamp = (x) => Math.max(0, Math.min(1, x));
function pulse(t, from = 0, to = 1) {
  if (t <= from || t >= to) return 0;
  return Math.sin((Math.PI * (t - from)) / (to - from)) ** 2;
}

function glow(ctx, x, y, radius, strength) {
  if (strength < 0.002) return;
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, "#fffff5");
  light.addColorStop(0.38, "#ffffd99c");
  light.addColorStop(1, "#f6ffb600");
  ctx.fillStyle = light;
  ctx.globalAlpha = clamp(strength * highlightGain);
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalAlpha = 1;
}

function connect(ctx, t) {
  // Travel diagonally along the metal, then catch the interlocking edges.
  const x = 45 + 710 * t;
  const shine = ctx.createLinearGradient(
    x - 96,
    800 - x + 56,
    x + 96,
    800 - x - 56,
  );
  shine.addColorStop(0, "#ffffdf00");
  shine.addColorStop(0.34, "#ffffeb27");
  shine.addColorStop(0.52, "#fffffda6");
  shine.addColorStop(0.72, "#ffffe736");
  shine.addColorStop(1, "#ffffdf00");
  ctx.globalAlpha = clamp(0.75 * highlightGain * Math.sin(Math.PI * t));
  ctx.fillStyle = shine;
  ctx.fillRect(0, 0, size, size);
  ctx.globalAlpha = 1;
  glow(ctx, 398, 398, 122, 0.48 * pulse(t, 0.32, 0.76));
}

function build(ctx, t) {
  const finished = pulse(t, 0.67, 1);
  for (let i = 0; i < 3; i++) {
    const u = clamp((t - i * 0.204) / 0.395);
    const y = [658, 519, 375][i];
    const x = 155 + 485 * u;
    // Follow the rounded V of each front bevel, bottom to top.
    const edge = y - 0.5 * Math.max(0, Math.abs(x - 397) - 9);
    glow(ctx, x, edge + 12, 122, 0.62 * pulse(u));
    ctx.save();
    ctx.translate(397, y + 12);
    ctx.scale(1, 0.32);
    glow(ctx, 0, 0, 279, 0.26 * pulse(u) + 0.34 * finished);
    ctx.restore();
  }
}

const arrow = new Path2D(
  "M314 630 Q308 624 310 600 L310 488 L268 488 Q235 480 253 450 L356 326 Q371 310 389 326 L488 452 Q504 484 471 488 L421 488 L421 627 Q417 644 396 644 L334 644 Q318 642 314 630Z",
);
function deploy(ctx, t) {
  const u = clamp(t / 0.64);
  ctx.save();
  ctx.clip(arrow);
  const y = 678 - 383 * u;
  const beam = ctx.createLinearGradient(0, y - 64, 0, y + 84);
  beam.addColorStop(0, "#ffffee00");
  beam.addColorStop(0.39, "#fffffcb8");
  beam.addColorStop(1, "#ffffde00");
  ctx.fillStyle = beam;
  ctx.globalAlpha = clamp(0.76 * highlightGain * Math.sin(Math.PI * u));
  ctx.fillRect(235, y - 64, 273, 148);
  ctx.restore();
  const release = pulse(t, 0.39, 1);
  glow(ctx, 375, 303, 202, 0.38 * release);
  glow(ctx, 399, 174, 161, 0.31 * release);
  glow(ctx, 158, 373, 144, 0.24 * release);
  glow(ctx, 600, 385, 152, 0.26 * release);
}

function live(ctx, t) {
  // Intersections and curvature are specific to the rails in live.webp.
  const u = clamp(t / 0.78);
  const v = clamp((t - 0.18) / 0.82);
  glow(ctx, 400, 79 + 639 * u, 96, 0.78 * pulse(u));
  glow(ctx, 81 + 638 * v, 431 - 38 * (2 * v - 1) ** 2, 108, 0.78 * pulse(v));
  for (const [x, y, start] of [
    [400, 276, 0.1],
    [400, 431, 0.29],
    [400, 599, 0.51],
    [185, 423, 0.17],
    [615, 423, 0.69],
  ]) {
    glow(ctx, x, y, 88, 0.59 * pulse(t, start, start + 0.29));
  }
}

const lights = [connect, build, deploy, live];

function makePass(image, index) {
  const layer = document.createElement("canvas");
  layer.className = "step-light";
  layer.setAttribute("aria-hidden", "true");
  layer.width = layer.height = 512;
  const ctx = layer.getContext("2d");
  if (!ctx) return;
  ctx.scale(layer.width / size, layer.height / size);
  image.after(layer);
  let lit = false;
  function draw(t) {
    const active = t > 0 && t < 1;
    if (!lit && !active) return;
    lit = active;
    ctx.clearRect(0, 0, size, size);
    if (!active) return;
    lights[index](ctx, t);
    // Clip to the real alpha channel, including the gaps in the chain and globe.
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(image, 0, 0, size, size);
    ctx.globalCompositeOperation = "source-over";
  }
  return { index, layer, draw };
}

export function mountStepLights(tiles, reduced) {
  const mobile = matchMedia("(max-width: 720px)");
  const images = [...tiles.querySelectorAll("button[data-step] img")];
  const passes = new Map();
  const visible = new Set();
  let frame = 0,
    last = 0,
    elapsed = 0;

  function paint(now) {
    if (!last || now - last >= 1000 / 30 - 1) {
      if (last) elapsed = (elapsed + Math.min(now - last, 100) / 1000) % loop;
      last = now;
      for (const image of visible) {
        const pass = passes.get(image);
        if (!pass) continue;
        // On phones start the selected step immediately, with a longer sweep.
        const phase = mobile.matches
          ? elapsed / 4.6
          : (elapsed - pass.index * 1.4) / 1.8;
        pass.draw(phase);
      }
    }
    frame = requestAnimationFrame(paint);
  }

  function sync() {
    if (document.hidden || reduced.matches || !visible.size) {
      cancelAnimationFrame(frame);
      frame = last = elapsed = 0;
      for (const pass of passes.values()) pass.draw(0);
      return;
    }
    for (const image of visible) {
      if (!image.naturalWidth || passes.has(image)) continue;
      const pass = makePass(image, Number(image.parentElement.dataset.step));
      if (pass) passes.set(image, pass);
    }
    if (!frame && passes.size) frame = requestAnimationFrame(paint);
  }

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const image = entry.target;
        if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
          if (mobile.matches && !visible.has(image)) elapsed = 0;
          visible.add(image);
        } else {
          visible.delete(image);
          passes.get(image)?.draw(0);
        }
      }
      sync();
    },
    { threshold: [0, 0.5] },
  );
  for (const image of images) {
    image.addEventListener("load", sync);
    observer.observe(image);
  }
  document.addEventListener("visibilitychange", sync);
  reduced.addEventListener("change", sync);
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    document.removeEventListener("visibilitychange", sync);
    reduced.removeEventListener("change", sync);
    for (const image of images) image.removeEventListener("load", sync);
    for (const pass of passes.values()) pass.layer.remove();
  };
}
