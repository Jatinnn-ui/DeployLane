export function mountMetal(button, reduced) {
  const canvas = button.querySelector("canvas");
  if (button.offsetWidth) {
    return startMetal(button, canvas, reduced);
  }
  let dispose;
  const start = () => {
    if (!button.offsetWidth || dispose) return;
    observer.disconnect();
    dispose = startMetal(button, canvas, reduced);
  };
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) start();
  }, { rootMargin: "300px" });
  observer.observe(button);
  return () => {
    observer.disconnect();
    dispose?.();
  };
}

// Sample the hero button's actual frame so pointer reflections stay in sync.
function titleFinish(title, source, refresh) {
  const layer = document.createElement("canvas");
  const page = title.closest(".lane-site") || document.documentElement;
  const mask = document.createElement("canvas");
  const ctx = layer.getContext("2d"), ink = mask.getContext("2d");
  if (!ctx || !ink) return;
  layer.setAttribute("aria-hidden", "true");
  title.append(layer);
  function resize(force = false) {
    if (!layer.isConnected) return;
    const style = getComputedStyle(title);
    const {width, height} = title.getBoundingClientRect();
    if (!force && mask.width === Math.round(width * 2) && mask.height === Math.round(height * 2)) return;
    layer.width = mask.width = Math.round(width * 2);
    layer.height = mask.height = Math.round(height * 2);
    ink.scale(2, 2);
    ink.font = style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
    if ("letterSpacing" in ink) ink.letterSpacing = style.letterSpacing;
    ink.textAlign = style.textAlign;
    ink.textBaseline = "alphabetic";
    const metrics = ink.measureText(title.textContent);
    const textX = style.textAlign === "center" ? width / 2 : style.textAlign === "right" ? width : 0;
    ink.fillText(title.textContent, textX, (height + metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2);
    if (force || layer.hasAttribute("data-ready")) refresh();
  }
  resize();
  const observer = new ResizeObserver(() => resize());
  observer.observe(layer);
  const theme = new MutationObserver(refresh);
  if (page) theme.observe(page, { attributeFilter: ["data-theme"] });
  if (document.fonts.status === "loading") document.fonts.ready.then(() => resize(true));
  return {
    paint(lightX) {
      if (!layer.width || !source.width) return;
      ctx.globalCompositeOperation = "copy";
      ctx.drawImage(mask, 0, 0);
      ctx.globalCompositeOperation = "source-in";
      const light = page?.dataset.theme === "light";
      // Darken the base metal first so the moving highlight keeps its contrast.
      const canFilter = "filter" in ctx;
      if (light && canFilter) ctx.filter = "hue-rotate(18deg) saturate(1.35) brightness(.43)";
      ctx.drawImage(source, 0, 0, layer.width, layer.height);
      ctx.globalCompositeOperation = "source-atop";
      const x = lightX * layer.width;
      const radius = layer.width * 0.21;
      const glint = ctx.createLinearGradient(x - radius, 0, x + radius, layer.height * 0.15);
      glint.addColorStop(0, "transparent");
      if (light) {
        if (canFilter) ctx.filter = "none";
        else {
          ctx.fillStyle = "rgba(0,44,0,.72)";
          ctx.fillRect(0, 0, layer.width, layer.height);
        }
        glint.addColorStop(0.24, "rgba(12,57,4,.38)");
        glint.addColorStop(0.39, "rgba(158,213,46,.46)");
        glint.addColorStop(0.5, "rgba(191,235,77,.74)");
        glint.addColorStop(0.61, "rgba(158,213,46,.46)");
        glint.addColorStop(0.8, "rgba(12,57,4,.38)");
      } else {
        glint.addColorStop(0.24, "rgba(65,108,0,.22)");
        glint.addColorStop(0.39, "rgba(249,255,186,.34)");
        glint.addColorStop(0.5, "rgba(255,255,232,.72)");
        glint.addColorStop(0.61, "rgba(249,255,186,.34)");
        glint.addColorStop(0.8, "rgba(65,108,0,.22)");
      }
      glint.addColorStop(1, "transparent");
      ctx.fillStyle = glint;
      ctx.fillRect(0, 0, layer.width, layer.height);
      const palette = light ? "light" : "dark";
      if (layer.dataset.ready !== palette) layer.dataset.ready = palette;
    },
    dispose() { theme.disconnect(); observer.disconnect(); layer.remove(); },
  };
}


// Cache the original Gaussian reflection profile at normalized coordinates.
// Translation and scaling are the only work left per button per frame.
function makeStripLight() {
  const c = document.createElement("canvas");
  const w = c.width = 384, h = c.height = 64;
  const ctx = c.getContext("2d");
  const pixels = ctx.createImageData(w, h);
  for (let row = 0; row < h; row++) {
    const y = 1 - (row + 0.5) / h;
    for (let col = 0; col < w; col++) {
      const x = (col + 0.5) / w * 1.24 - 0.62 - 0.12 * (y - 0.5);
      const shine = Math.exp(-28 * x * x);
      const glint = (0.26 * shine + 0.1 * shine ** 5) * (0.46 + 0.54 * y);
      const i = 4 * (row * w + col);
      pixels.data[i] = 255;
      pixels.data[i + 1] = 255;
      pixels.data[i + 2] = 232;
      pixels.data[i + 3] = 255 * (glint + 0.10 * shine);
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return c;
}
// Base rendered from the supplied @hyperiux metallic shader. Its material
// is constant. Only the strip light moves across the brushed finish.
let base, strip;
function startMetal(button, canvas, reduced) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  if (!base) {
    base = new Image();
    base.src = "/landing/lane/brushed.webp";
    strip = makeStripLight();
  }
  const title = button.closest(".hero")?.querySelector("#headline em");
  const loginButton = button.closest(".dl-login") !== null;
  const interactiveOnly = !loginButton && !title;
  const finish = title && titleFinish(title, canvas, refresh);
  let frame = 0, previous = 0, lightX = -0.12, pointerX = null, visible = true;
  function follow(event) {
    if (event.pointerType !== "mouse" || reduced.matches) return;
    const bounds = button.getBoundingClientRect();
    pointerX = (event.clientX - bounds.left) / bounds.width;
    if (interactiveOnly && !frame) refresh();
  }
  function release() {
    pointerX = null;
    if (interactiveOnly) refresh();
  }
  let lastLight;
  function draw(now) {
    frame = 0;
    if (!visible || document.hidden || !base.naturalWidth || !canvas.width || !canvas.height) return;
    if (previous && !reduced.matches) {
      const dt = Math.min(60, now - previous) * 0.001;
      if (pointerX !== null) {
        lightX += (pointerX - lightX) * (1 - Math.exp(-9 * dt));
      } else if (interactiveOnly) {
        lightX = -0.12;
      } else if (loginButton) {
        lightX += dt * 0.35;
        if (lightX > 1.15) lightX -= 1.3;
      } else {
        // Resume from the last pointer position, wrapping outside the pill.
        lightX += dt * 0.35;
        if (lightX > 1.65) lightX -= 2.3;
      }
    }
    previous = now;
    // Once the glint is fully outside the pill the brushed surface is static.
    const next = reduced.matches ? 0.28 : Math.max(-0.62, Math.min(1.62, lightX));
    if (lastLight === undefined || Math.abs(next - lastLight) > 0.0001) {
      const { width, height } = canvas;
      ctx.drawImage(base, 0, 0, width, height);
      ctx.drawImage(strip, (next - 0.62) * width, 0, 1.24 * width, height);
      if (!canvas.hasAttribute("data-metal")) canvas.dataset.metal = "";
      finish?.paint(next);
      lastLight = next;
    }
    if (!reduced.matches && (!interactiveOnly || Math.abs(lightX - (pointerX ?? -0.12)) > 0.001)) {
      frame = requestAnimationFrame(draw);
    }
  }
  function refresh() {
    lastLight = undefined;
    cancelAnimationFrame(frame);
    previous = 0;
    frame = requestAnimationFrame(draw);
  }
  function sizeCanvas() {
    lastLight = undefined;
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    const ratio = 2; // Supersample the brushed grain even on standard-density displays.
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    previous = 0;
    cancelAnimationFrame(frame);
    draw(performance.now());
  }
  const resize = new ResizeObserver(() => {
    if (canvas.width !== canvas.clientWidth * 2 || canvas.height !== canvas.clientHeight * 2) sizeCanvas();
  });
  base.addEventListener("load", refresh);
  sizeCanvas();
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    refresh();
  });
  resize.observe(canvas);
  observer.observe(button);
  button.addEventListener("pointermove", follow);
  button.addEventListener("pointerleave", release);
  button.addEventListener("pointercancel", release);
  document.addEventListener("visibilitychange", refresh);
  reduced.addEventListener("change", refresh);
  return () => {
    button.removeEventListener("pointermove", follow);
    button.removeEventListener("pointerleave", release);
    button.removeEventListener("pointercancel", release);
    resize.disconnect();
    observer.disconnect();
    document.removeEventListener("visibilitychange", refresh);
    reduced.removeEventListener("change", refresh);
    cancelAnimationFrame(frame);
    base.removeEventListener("load", refresh);
    finish?.dispose();
  };
}
