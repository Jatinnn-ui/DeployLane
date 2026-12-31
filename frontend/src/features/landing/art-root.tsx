import { mountWordmark } from "./wordmark";
import type { FlowInput, FlowView, createFlow } from "./flow-renderer";
import type { FlowMessage } from "./flow.worker";

function startArt(page: HTMLElement) {
  let disposed = false;
  const signature = page.querySelector<HTMLElement>(".vfoot-stage")!;
  const logo = new Image();
  let stopLogo: (() => void) | undefined;
  logo.onload = () => {
    if (!disposed) stopLogo = mountWordmark(signature, logo);
  };
  logo.src = "/landing/lane/lettering.svg";

  const compact = matchMedia("(max-width: 720px)");
  const roots = [".hero-stage", ".vfoot"].map((selector, index) => {
    const root = document.createElement("div");
    root.className = index === 0 ? "hero-flow" : "vfoot-bg";
    root.setAttribute("aria-hidden", "true");
    page.querySelector(selector)?.append(root);
    return root;
  });
  // The first ResizeObserver delivery supplies the laid-out dimensions before
  // paint. Reading both rectangles here forces synchronous layout during startup.
  const views: FlowView[] = roots.map((_, index) => ({
    hero: index === 0,
    story: index === 0 && !!page.querySelector(".story-art"),
    width: 0, height: 0, dpr: devicePixelRatio,
    compact: compact.matches, palette: page.dataset.theme || "dark",
    visible: false, start: 0, end: 1,
  }));
  const inRange = roots.map(() => false);
  let worker: Worker | undefined;
  // Keep a single live surface and move it
  // in the gap between them, retaining the GPU programs and both clocks.
  let active = 0;
  let canvas = document.createElement("canvas");
  roots[active].append(canvas);
  let local: ReturnType<typeof createFlow>;
  let initialized = false;
  let startup = 0;
  function send(index: number, event: FlowInput) {
    if (!initialized || disposed || active !== index) return;
    if (worker) worker.postMessage({ type: "input", index, event } satisfies FlowMessage);
    else local?.input(event);
  }
  function refresh(index: number, patch: Partial<FlowView>) {
    views[index] = { ...views[index], ...patch };
    send(index, { type: "view", view: views[index] });
  }
  function present(index: number, palette: string | null) {
    if (index !== active) return;
    if (!palette) delete canvas.dataset.palette;
    else if (palette === views[index].palette) {
      canvas.dataset.palette = palette;
      if (index === 1) page.dispatchEvent(new Event("footer-frame"));
    }
  }

  // An OffscreenCanvas stays attached to each DOM canvas. No pixel buffers
  // or per-frame messages cross the main thread during animation.
  async function fallback() {
    if (disposed) return;
    initialized = false;
    worker?.terminate();
    worker = undefined;
    const [{ createFlow }, data] = await Promise.all([
      import("./flow-renderer"),
      import("./graphics").then(module => module.prepareGraphics()),
    ]);
    if (disposed) return;
    canvas.remove();
    canvas = document.createElement("canvas");
    roots[active].append(canvas);
    local = createFlow(canvas, data, views[active], palette => present(active, palette));
    initialized = true;
  }
  if (typeof HTMLCanvasElement.prototype.transferControlToOffscreen !== "function" ||
      typeof Worker === "undefined") {
    void fallback();
  } else {
    try {
      const thread = new Worker(new URL("./flow.worker.ts", import.meta.url), { type: "module" });
      worker = thread;
      thread.onerror = event => {
        console.warn("Flow worker unavailable, switching to local rendering.", event.message);
        event.preventDefault();
        if (thread === worker) void fallback();
      };
      thread.onmessage = ({ data }) => {
        if (!disposed && thread === worker) present(data.index, data.palette);
      };
      // Fetch the worker now, but let the browser present the first page frame
      // and report both canvas sizes before starting the graphics driver.
      startup = requestAnimationFrame(() => {
        startup = requestAnimationFrame(() => {
          if (disposed || thread !== worker) return;
          try {
            const surface = canvas.transferControlToOffscreen();
            thread.postMessage({ type: "init", surface, view: views[active] } satisfies FlowMessage, [surface]);
            initialized = true;
          } catch {
            void fallback();
          }
        });
      });
    } catch {
      void fallback();
    }
  }

  const resize = new ResizeObserver(entries => {
    for (const { target, contentRect } of entries) {
      const index = roots.indexOf(target as HTMLDivElement);
      refresh(index, { width: contentRect.width, height: contentRect.height, dpr: devicePixelRatio });
    }
  });
  function select(index: number) {
    if (index === active) return;
    active = index;
    delete canvas.dataset.palette;
    roots[index].append(canvas);
    send(index, { type: "view", view: views[index] });
  }
  const visibility = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const index = roots.indexOf(entry.target as HTMLDivElement);
      const { top, height } = entry.boundingClientRect;
      const near = entry.isIntersecting;
      inRange[index] = near;
      const crop = near && height > 0 && height <= (entry.rootBounds?.height ?? 0);
      refresh(index, {
        visible: near && !document.hidden,
        start: crop ? Math.max(0, (entry.intersectionRect.top - top - 96) / height) : 0,
        end: crop ? Math.min(1, (entry.intersectionRect.bottom - top + 96) / height) : 1,
      });
    }
    // Short pages can show both sections. Keep the current surface until it leaves.
    if (!inRange[active] && inRange[1 - active]) select(1 - active);
    // Prime the next surface only once the previous one has left the screen.
    if (!inRange[0] && !inRange[1]) {
      for (const entry of entries) {
        const index = roots.indexOf(entry.target as HTMLDivElement);
        if (index === active && entry.boundingClientRect.height > 0) {
          select(index === 0 ? 1 : 0);
          break;
        }
      }
    }
  }, { rootMargin: "120px 0px", threshold: Array.from({ length: 33 }, (_, i) => i / 32) });
  const sync = () => views.forEach((_, index) => refresh(index, {
    palette: page.dataset.theme || "dark", compact: compact.matches,
    visible: inRange[index] && !document.hidden, dpr: devicePixelRatio,
  }));
  const theme = new MutationObserver(sync);
  theme.observe(page, { attributeFilter: ["data-theme"] });
  const controller = new AbortController();
  const options = { passive: true, signal: controller.signal };
  compact.addEventListener("change", sync, options);
  document.addEventListener("visibilitychange", sync, options);
  roots.forEach((root, index) => {
    resize.observe(root);
    visibility.observe(root);
    const leave = () => send(index, { type: "pointer", position: null });
    const move = (e: PointerEvent) => {
      const rect = root.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      send(index, { type: "pointer", position: [(e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height] });
    };
    root.addEventListener("pointermove", move, options);
    root.addEventListener("pointerenter", move, options);
    root.addEventListener("pointerdown", move, options);
    root.addEventListener("pointerup", e => { if (e.pointerType !== "mouse") leave(); }, options);
    root.addEventListener("pointercancel", leave, options);
    root.addEventListener("pointerleave", leave, options);
    window.addEventListener("blur", leave, options);
  });
  return () => {
    disposed = true;
    cancelAnimationFrame(startup);
    controller.abort();
    theme.disconnect();
    resize.disconnect();
    visibility.disconnect();
    logo.onload = null;
    stopLogo?.();
    worker?.terminate();
    local?.dispose();
    roots.forEach(root => root.remove());
  };
}

export function mountArt(page: HTMLElement) {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let stop: (() => void) | undefined;
  // Pages without a hero only need WebGL when the footer approaches.
  let ready = !!page.querySelector(".hero-stage");
  const footer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    ready = true;
    footer.disconnect();
    sync();
  }, { rootMargin: "200px" });
  if (!ready) footer.observe(page.querySelector(".vfoot")!);
  const sync = () => {
    if (ready && !motion.matches) stop ??= startArt(page);
    else {
      stop?.();
      stop = undefined;
    }
  };
  motion.addEventListener("change", sync);
  sync();
  return () => {
    footer.disconnect();
    motion.removeEventListener("change", sync);
    stop?.();
  };
}
