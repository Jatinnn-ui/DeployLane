// Adapted from the supplied UI HUB footer.
// ── Interactive Wordmark Canvas (UI HUB) ───────────────────────────────────

const FONT_FAMILY = `"Inter", "InterVariable", system-ui, sans-serif`;

type Pt = { x: number; y: number; top: boolean; g: string; ox: number; oy: number };

export function mountWordmark(target: HTMLElement, logo: HTMLImageElement) {
  const c = document.createElement("canvas");
  c.setAttribute("aria-hidden", "true");
  c.className = "vfoot-art";
  const x = c.getContext("2d");
  if (!x) return;
  target.append(c);

  const glyphs = "+*=#%-:.";
  const stray = "01[]{}<>?=@*.|";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const SPLIT = 0.64,
    BLEND = 0.45,
    FADE_END = 1;
  let W = 0,
    H = 0,
    cell = 6,
    dpr = 1;
  let pts: Pt[] = [];
  const rowStyles: string[] = [];
  let dust: { x: number; y: number; g: string; p: number }[] = [];
  let sparks: { x: number; y: number; vx: number; vy: number; g: string; life: number }[] = [];
  let solid: HTMLCanvasElement | null = null,
    work: HTMLCanvasElement | null = null,
    wx: CanvasRenderingContext2D | null = null;
  const ptr = { x: -9999, y: -9999, sx: -9999, sy: -9999, on: false, h: 0, lx: 0, ly: 0 };

  let raf = 0,
    running = false,
    disposed = false,
    built = false;

  function build() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    const r = c!.getBoundingClientRect();
    const nw = Math.round(r.width),
      nh = Math.round(r.height);
    if (nw < 2 || nh < 2) return;
    if (built && W === nw && H === nh && c!.width === Math.round(nw * dpr)) return;
    W = nw;
    H = nh;
    const bw = Math.max(1, Math.round(W * dpr));
    const bh = Math.max(1, Math.round(H * dpr));
    c!.width = bw;
    c!.height = bh;
    x!.setTransform(dpr, 0, 0, dpr, 0, 0);
    cell = Math.max(3, Math.round(W / 175));
    const o = document.createElement("canvas"),
      ox = o.getContext("2d", { willReadFrequently: true })!;
    o.width = W;
    o.height = H;
    ox.drawImage(logo, 0, 0, W, H);
    const d = ox.getImageData(0, 0, W, H).data;
    pts = [];
    rowStyles.length = 0;
    for (let y = 0; y < H; y += cell)
      for (let xx = 0; xx < W; xx += cell * 0.62) {
        const px = Math.min(W - 1, xx | 0);
        const py = Math.min(H - 1, y | 0);
        const a = d[(py * W + px) * 4 + 3];
        if (a > 110)
          pts.push({
            x: xx,
            y,
            top: y + cell * 0.5 < H * BLEND,
            g: glyphs[(Math.random() * glyphs.length) | 0],
            ox: 0,
            oy: 0,
          });
      }
    solid = document.createElement("canvas");
    solid.width = bw;
    solid.height = bh;
    const sx = solid.getContext("2d")!;
    sx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const gr = sx.createLinearGradient(0, H * 0.1, 0, H * FADE_END);
    gr.addColorStop(0, "#fafff3");
    gr.addColorStop(0.26, "#c0cec6");
    gr.addColorStop(0.42, "#ffffff");
    gr.addColorStop(0.62, "#e1ebdfff");
    gr.addColorStop(0.83, "#d7efaedf");
    gr.addColorStop(1, "#c2ef88c9");
    sx.drawImage(logo, 0, 0, W, H);
    sx.globalCompositeOperation = "source-in";
    sx.fillStyle = gr;
    sx.fillRect(0, 0, W, H);
    work = document.createElement("canvas");
    work.width = bw;
    work.height = bh;
    wx = work.getContext("2d")!;
    wx.setTransform(dpr, 0, 0, dpr, 0, 0);
    dust = Array.from({ length: Math.round(W / 40) }, () => ({
      x: W * (0.3 + Math.random() * 0.35),
      y: H * (0.05 + Math.random() * 0.5),
      g: stray[(Math.random() * stray.length) | 0],
      p: Math.random() * Math.PI * 2,
    }));
    sparks = [];
    built = true;
    return true;
  }

  // The page may have been open for minutes before the logo appears. Anchor
  // its first sweep to the left edge on entry, then keep the original cycle.
  let firstVisible: number | undefined;
  function frame(t: number) {
    raf = 0;
    if (disposed) return;
    if (!built || !solid || !work || !wx) {
      build();
      if (!built || !solid || !work || !wx) {
        if (!reduce && running) raf = requestAnimationFrame(frame);
        return;
      }
    }
    ptr.sx += (ptr.x - ptr.sx) * 0.22;
    ptr.sy += (ptr.y - ptr.sy) * 0.22;
    ptr.h += ((ptr.on ? 1 : 0) - ptr.h) * 0.08;
    const R = Math.max(44, W * 0.12) * (0.4 + 0.6 * ptr.h);
    const hov = ptr.h > 0.01;

    x!.clearRect(0, 0, W, H);

    if (hov) {
      wx.save();
      wx.setTransform(1, 0, 0, 1, 0, 0);
      wx.clearRect(0, 0, work.width, work.height);
      wx.drawImage(solid, 0, 0);
      wx.restore();
      wx.globalCompositeOperation = "destination-out";
      const hole = wx.createRadialGradient(ptr.sx, ptr.sy, 0, ptr.sx, ptr.sy, R);
      for (let i = 0; i <= 12; i++) {
        const f = 1 - i / 12;
        hole.addColorStop(i / 12, "rgba(0,0,0," + (ptr.h * 0.68 * f * f * (3 - 2 * f)).toFixed(3) + ")");
      }
      wx.fillStyle = hole;
      wx.fillRect(0, 0, W, H);
      wx.globalCompositeOperation = "source-over";
      x!.drawImage(work, 0, 0, W, H);
    } else {
      x!.drawImage(solid, 0, 0, W, H);
    }

    x!.font = `${cell * 1.05}px ${FONT_FAMILY}`;
    const elapsed = firstVisible === undefined ? 0 : Math.max(0, t - firstVisible);
    const phase = (elapsed + 3472 * 0.3 / 1.6) % 5600;
    const sweep = Math.min(1, phase / 3472) * (W * 1.6) - W * 0.3;
    let styledRow = -1;
    for (const p of pts) {
      if (p.top && !hov && !p.ox && !p.oy) continue;
      let near = 0;
      if (hov) {
        const dx = p.x - ptr.sx,
          dy = p.y - ptr.sy,
          dd = Math.hypot(dx, dy);
        const f = Math.max(0, 1 - dd / R);
        near = f * f * (3 - 2 * f) * ptr.h;
        const push = near * near * cell * 1.6,
          k = dd || 1;
        p.ox += ((dx / k) * push - p.ox) * 0.2;
        p.oy += ((dy / k) * push - p.oy) * 0.2;
      } else {
        p.ox *= 0.85;
        p.oy *= 0.85;
      }

      if (p.top) {
        const show = near;
        if (show <= 0.02) continue;
        if (Math.random() < 0.12 * show)
          p.g = glyphs[(Math.random() * glyphs.length) | 0];
        styledRow = -1;
        x!.fillStyle = `rgba(${Math.round(180 + show * 56)},${Math.round(225 + show * 30)},136,${Math.min(1, show * 1.2)})`;
        x!.fillText(p.g, p.x + p.ox, p.y + cell + p.oy);
        continue;
      }
      const lit = Math.max(0, 1 - Math.abs(p.x - sweep) / (W * 0.16));
      // Resting glyphs on a scanline share their color. Only the moving
      // sweep and the pointer require per-character color calculations.
      const resting = !lit && !near;
      if (resting && rowStyles[p.y]) {
        if (styledRow !== p.y) x!.fillStyle = rowStyles[p.y];
        styledRow = p.y;
        x!.fillText(p.g, p.x + p.ox, p.y + cell + p.oy);
        continue;
      }
      const depth = Math.max(0, (p.y / H - SPLIT) / (1 - SPLIT));
      const r0 = Math.min(1, Math.max(0, (p.y / H - BLEND) / (FADE_END - BLEND)));
      const ramp = r0 * r0 * (3 - 2 * r0);
      const glow = Math.max(lit * 0.6, near);
      const a = Math.min(
        1,
        ((0.85 - depth * 0.6 + lit * 0.25) * ramp + near * 0.6),
      );
      const color = `rgba(${Math.round(150 + glow * 80)},${Math.round(219 + glow * 36)},${Math.round(62 + glow * 54)},${a})`;
      x!.fillStyle = color;
      if (resting) rowStyles[p.y] = color;
      styledRow = resting ? p.y : -1;
      if ((lit > 0.4 && Math.random() < 0.04) || Math.random() < 0.1 * near)
        p.g = glyphs[(Math.random() * glyphs.length) | 0];
      x!.fillText(p.g, p.x + p.ox, p.y + cell + p.oy);
    }

    x!.font = `${Math.max(9, cell * 1.3)}px ${FONT_FAMILY}`;
    for (const s of dust) {
      const a = 0.15 + 0.3 * (0.5 + 0.5 * Math.sin(t / 900 + s.p));
      x!.fillStyle = `rgba(200,205,220,${a})`;
      x!.fillText(s.g, s.x, s.y);
    }
    if (!c!.hasAttribute("data-ready")) c!.dataset.ready = "";
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx;
      s.y += s.vy;
      s.vy -= 0.02;
      s.life -= 0.018;
      if (s.life <= 0) {
        sparks.splice(i, 1);
        continue;
      }
      x!.fillStyle = `rgba(210,215,235,${s.life * 0.7})`;
      x!.fillText(s.g, s.x, s.y);
    }

    if (!reduce && running) raf = requestAnimationFrame(frame);
  }

  const play = () => {
    if (disposed) return;
    running = true;
    if (!raf) raf = requestAnimationFrame(frame);
  };
  const pause = () => {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };

  function move(e: PointerEvent) {
    const r = c!.getBoundingClientRect();
    const px = e.clientX - r.left,
      py = e.clientY - r.top;
    const inside = px >= 0 && py >= -r.height * 0.15 && px <= r.width && py <= r.height;
    if (inside && !ptr.on) {
      ptr.sx = px;
      ptr.sy = py;
    }
    ptr.on = inside;
    ptr.x = px;
    ptr.y = py;
    if (inside) {
      const sp = Math.hypot(px - ptr.lx, py - ptr.ly);
      if (sp > 3 && sparks.length < 60 && Math.random() < 0.6) {
        const ang = Math.random() * Math.PI * 2,
          d = Math.random() * W * 0.06;
        sparks.push({
          x: px + Math.cos(ang) * d,
          y: py + Math.sin(ang) * d,
          vx: (Math.random() - 0.5) * 0.6,
          vy: (Math.random() - 0.5) * 0.6,
          g: stray[(Math.random() * stray.length) | 0],
          life: 1,
        });
      }
    }
    ptr.lx = px;
    ptr.ly = py;
  }
  const leave = () => {
    ptr.on = false;
  };

  frame(performance.now());
  const resize = new ResizeObserver(() => {
    if (!build()) return;
    // Resizing clears the bitmap. Repaint before the browser presents it.
    if (raf) cancelAnimationFrame(raf);
    frame(performance.now());
  });
  resize.observe(c);
  const visibility = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return pause();
    firstVisible ??= entry.time;
    if (reduce) frame(performance.now());
    else play();
  });
  visibility.observe(c);
  c.addEventListener("pointermove", move);
  c.addEventListener("pointerleave", leave);
  return () => {
    disposed = true;
    pause();
    resize.disconnect();
    visibility.disconnect();
    c.removeEventListener("pointermove", move);
    c.removeEventListener("pointerleave", leave);
    c.remove();
  };
}

