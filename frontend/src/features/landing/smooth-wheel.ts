// Smooth coarse wheel steps only. Leave touch, small trackpad deltas and
// nested scrolling surfaces to the browser.
export function smoothWheel(page: HTMLElement) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const controller = new AbortController();
  const { signal } = controller;
  let frame = 0;
  let target = 0;
  let last = 0;
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }
  function tick(now: number) {
    const remaining = target - window.scrollY;
    const dt = Math.max(1, Math.min(64, now - last));
    last = now;
    const done = Math.abs(remaining) < 1 || motion.matches;
    const step = Math.sign(remaining) * Math.max(1, Math.abs(remaining) * (1 - Math.exp(-dt / 70)));
    const before = window.scrollY;
    window.scrollTo({ top: done ? target : before + step, behavior: 'instant' });
    frame = done || before === window.scrollY ? 0 : requestAnimationFrame(tick);
  }
  page.addEventListener('wheel', event => {
    const mode = event.deltaMode;
    const dy = event.deltaY;
    if (motion.matches || !event.cancelable || event.defaultPrevented || event.ctrlKey ||
        event.shiftKey || event.metaKey || event.deltaX || !dy || mode === 2 ||
        (!mode && (Math.abs(dy) < 80 || !Number.isInteger(dy)))) return stop();
    for (const item of event.composedPath()) {
      if (item === page) break;
      if (item instanceof HTMLElement && (item.matches('input, textarea, select, [contenteditable]') ||
          (item.scrollHeight > item.clientHeight && /auto|scroll/.test(getComputedStyle(item).overflowY)))) return stop();
    }
    const base = frame && Math.sign(target - scrollY) === Math.sign(dy) ? target : scrollY;
    const limit = document.documentElement.scrollHeight - innerHeight;
    target = Math.max(0, Math.min(limit, base + dy * (mode === 1 ? 16 : 1)));
    if (target === scrollY) return stop();
    event.preventDefault();
    if (!frame) {
      last = performance.now() - 10;
      frame = requestAnimationFrame(tick);
    }
  }, { passive: false, signal });
  for (const name of ['pointerdown', 'touchstart', 'keydown', 'blur', 'hashchange']) {
    window.addEventListener(name, stop, { passive: true, signal });
  }
  return () => { stop(); controller.abort(); };
}
