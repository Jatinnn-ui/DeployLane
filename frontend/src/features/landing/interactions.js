import { mountMetal } from "./hero-metal";

export function mountLanding(page, route) {
  const cleanup = [];
  const listen = (node, event, handler, options) => {
    node.addEventListener(event, handler, options);
    cleanup.push(() => node.removeEventListener(event, handler, options));
  };
  const favicon = document.querySelector("link[rel=icon]"),
    meta = document.querySelector("meta[name=theme-color]");
  const original = [favicon.href, favicon.type, meta.content];
  favicon.type = "image/svg+xml";

  const $ = (selector) => page.querySelector(selector);
  const $$ = (selector) => Array.from(page.querySelectorAll(selector));

  const theme = $("#theme");
  function applyTheme(name) {
    page.dataset.theme = name;
    document.documentElement.dataset.theme = name;
    document.querySelector('meta[name="color-scheme"]')?.setAttribute("content", name);
    $("glyph-card-black").setAttribute("appearance", name);
    favicon.href = "/landing/lane/tab-" + name + ".svg";
    const dark = name === "dark";
    theme.title = "Switch to " + (dark ? "light" : "dark") + " mode";
    theme.setAttribute("aria-label", theme.title);
    meta.content = dark ? "#090b0c" : "#f8f8f1";
  }
  let initial = "dark";
  try {
    if (localStorage.getItem("deploylane.theme") === "light") initial = "light";
  } catch {}
  applyTheme(initial);
  let switchFrame;
  cleanup.push(() => {
    cancelAnimationFrame(switchFrame);
    page.classList.remove("switching");
  });
  listen(theme, "click", () => {
    cancelAnimationFrame(switchFrame);
    page.classList.add("switching");
    switchFrame = requestAnimationFrame(() => {
      switchFrame = requestAnimationFrame(() => page.classList.remove("switching"));
    });
    applyTheme(page.dataset.theme === "dark" ? "light" : "dark");
    try {
      localStorage.setItem("deploylane.theme", page.dataset.theme);
    } catch {}
  });

  const menuBtn = $("#menu-btn"),
    menu = $("#menu");
  function toggleMenu(open) {
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    menu.classList.toggle("open", open);
  }
  menuBtn.onclick = () => toggleMenu(!menu.classList.contains("open"));
  listen(page, "click", (e) => {
    if (!menuBtn.contains(e.target)) toggleMenu(false);
  });
  listen(document, "keydown", (e) => {
    if (e.key === "Escape" && menu.classList.contains("open")) {
      toggleMenu(false);
      menuBtn.focus();
    }
  });
  listen(document, "focusin", (e) => {
    if (!e.target.closest(".header")) toggleMenu(false);
  });

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let disposed = false;
  cleanup.push(() => { disposed = true; });
  // Start each effect once, either on approach or during idle preparation.
  function prepareEffect(node) {
    if (disposed) return;
    warmNear.unobserve(node);
    if (node === stepsList) {
      void import("./step-lights.js").then(({ mountStepLights }) => {
        if (!disposed) cleanup.push(mountStepLights(stepsList, reduced));
      });
    } else if (node === gallery) {
      galleryStarted = true;
      loadSlides(gallery);
      void import("./infra-lights.js").then(({ mountLights }) => {
        if (!disposed) cleanup.push(mountLights(gallery, reduced));
      });
    } else cleanup.push(mountMetal(node, reduced));
  }
  const warmNear = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) prepareEffect(entry.target);
  }, { rootMargin: "600px 0px" });
  for (const button of page.querySelectorAll(".metal-fill")) {
    if (button.closest(".hero, .header")) cleanup.push(mountMetal(button, reduced));
    else warmNear.observe(button);
  }
  cleanup.push(() => warmNear.disconnect());

  for (const row of $$(".logo-track")) {
    const copy = row.firstElementChild.cloneNode(true);
    copy.setAttribute("aria-hidden", "true");
    row.append(copy);
    cleanup.push(() => copy.remove());
  }
  const glyph = $("glyph-card-black");
  let glyphPending = false;
  function prepareGlyph() {
    if (glyphPending || disposed) return;
    glyphPending = true;
    approachingCard.disconnect();
    const fallback = () => { if (!disposed) void import("./glyph-card.js"); };
    if (!HTMLCanvasElement.prototype.transferControlToOffscreen || customElements.get("glyph-card-black")) {
      fallback();
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.className = "glyph-surface";
    let worker;
    let visible = false;
    const controller = new AbortController();
    const options = { passive: true, signal: controller.signal };
    const view = () => ({
      clientWidth: glyph.clientWidth, clientHeight: glyph.clientHeight,
      dpr: devicePixelRatio, appearance: page.dataset.theme,
      reduced: reduced.matches, visible: visible && !document.hidden,
    });
    const sync = () => worker?.postMessage({ view: view() });
    const size = new ResizeObserver(sync);
    const theme = new MutationObserver(sync);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    const stop = () => {
      controller.abort();
      size.disconnect();
      theme.disconnect();
      observer.disconnect();
      worker?.terminate();
      worker = undefined;
      canvas.remove();
    };
    try {
      worker = new Worker(new URL("./glyph-card.js", import.meta.url), { type: "module" });
      worker.onerror = event => {
        event.preventDefault();
        stop();
        fallback();
      };
      worker.onmessage = ({ data }) => {
        if (data.ready && !disposed && worker) canvas.dataset.ready = data.ready;
      };
      const surface = canvas.transferControlToOffscreen();
      const attributes = Object.fromEntries([...glyph.attributes].map(a => [a.name, a.value]));
      worker.postMessage({ canvas: surface, attributes, view: view() }, [surface]);
      glyph.append(canvas);
      const point = event => {
        const box = glyph.getBoundingClientRect();
        worker?.postMessage({ pointer: [(event.clientX-box.left)/box.width, (event.clientY-box.top)/box.height] });
      };
      glyph.addEventListener("pointermove", point, options);
      glyph.addEventListener("pointerdown", point, options);
      document.addEventListener("visibilitychange", sync, options);
      reduced.addEventListener("change", sync, options);
      size.observe(glyph);
      theme.observe(page, { attributeFilter: ["data-theme"] });
      observer.observe(glyph);
      cleanup.push(stop);
    } catch {
      stop();
      fallback();
    }
  }
  let galleryStarted = false;
  const gallery = $(".infra .gallery");
  const stepsList = $(".steps .tiles");
  // Request the full-resolution artwork together so a swipe never waits for
  // horizontal intersection. Step lighting already listens for each image load.
  function loadSlides(container) {
    for (const image of container.querySelectorAll("img[data-src]")) {
      image.fetchPriority = "auto";
      if (!image.hasAttribute("src")) image.src = image.dataset.src;
    }
  }
  const stepImages = new IntersectionObserver(entries => {
    if (disposed || !entries.some(entry => entry.isIntersecting)) return;
    stepImages.disconnect();
    loadSlides(stepsList);
  }, { rootMargin: "600px 0px" });
  stepImages.observe(stepsList);
  // Decode one slide per idle turn. Intersection still takes priority on fast jumps.
  const pending = [...page.querySelectorAll("img[data-src]")];
  let idle;
  function prepareSlide() {
    if (disposed || !window.requestIdleCallback) return;
    if (!pending.length) return;
    idle = requestIdleCallback(() => {
      if (disposed) return;
      const image = pending.shift();
      if (!image.hasAttribute("src")) {
        image.fetchPriority = "low";
        image.src = image.dataset.src;
      }
      image.decode().then(async () => {
        if (disposed || galleryStarted || reduced.matches || !gallery.contains(image)) return prepareSlide();
        const { prepareMask } = await import("./infra-lights.js");
        if (disposed || galleryStarted) return;
        // Decode completion can occur during a scroll. Scan the pixels in a
        // separate idle slot, one image at a time, unless the gallery took over.
        idle = requestIdleCallback(() => {
          if (!disposed && !galleryStarted) prepareMask(image);
          prepareSlide();
        });
      }).catch(prepareSlide);
    }, { timeout: 250 });
  }
  const slidesWarmup = setTimeout(prepareSlide, 600);
  // Start after the first paint, or immediately on a deep link.
  const approachingCard = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) prepareGlyph();
  }, { rootMargin: "150% 0px" });
  approachingCard.observe(glyph);
  const cardFrame = requestAnimationFrame(() => {
    if (HTMLCanvasElement.prototype.transferControlToOffscreen) prepareGlyph();
  });
  cleanup.push(() => {
    cancelAnimationFrame(cardFrame);
    clearTimeout(slidesWarmup);
    if (idle !== undefined) cancelIdleCallback(idle);
    stepImages.disconnect();
    approachingCard.disconnect();
  });
  warmNear.observe(stepsList);
  warmNear.observe(gallery);
  const configureGlyph = () => {
    glyph.set?.({ density: Math.max(12, Math.round(glyph.clientHeight / 11)) });
    glyph._g?.debug.freeze(reduced.matches);
  };
  listen(glyph, "ready", configureGlyph);
  listen(reduced, "change", configureGlyph);
  const glyphSize = new ResizeObserver(configureGlyph);
  glyphSize.observe(glyph);
  cleanup.push(() => glyphSize.disconnect());
  const artwork = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        entry.target.classList.toggle("in-view", entry.isIntersecting);
      }
    },
    { rootMargin: "100px" },
  );
  for (const node of [glyph, $(".trusted"), $("#headline")]) artwork.observe(node);
  cleanup.push(() => artwork.disconnect());
  const mobileSteps = matchMedia(
    "(max-width: 720px) and (min-height: 540px) and (prefers-reduced-motion: no-preference)",
  );
  for (const track of $$(".step-track")) {
    const panel = track.querySelector(".step-panel");
    const tiles = panel.querySelector(".tiles,.gallery");

    {
      const controls = document.createElement("div");
      controls.className = "gallery-dots";
      panel.append(controls);
      cleanup.push(() => controls.remove());
      const labels = Array.from(tiles.children, card =>
        card.querySelector("h3,strong").innerText.replace(/\s+/g, " "),
      );
      const dots = Array.from(tiles.children, (card, index) => {
        const button = document.createElement("button");
        const label = labels[index];
        button.setAttribute("aria-label", "Show " + label);
        controls.append(button);
        listen(button, "click", () => {
          if (mobileSteps.matches) {
            currentStep = -1;
            scheduleSteps();
            const start =
              window.scrollY +
              track.getBoundingClientRect().top -
              parseFloat(getComputedStyle(panel).top);
            window.scrollTo({
              top:
                start +
                (index * (track.clientHeight - panel.offsetHeight)) / (tiles.children.length - 1),
              behavior: "smooth",
            });
          } else {
            tiles.scrollTo({ left: card.offsetLeft, behavior: reduced.matches ? "instant" : "smooth" });
          }
        });
        return button;
      });
      let lastActive = -1;
      function updateDots() {
        const active = Math.round(tiles.scrollLeft / (tiles.clientWidth || 1));
        if (active === lastActive) return;
        lastActive = active;
        dots.forEach((dot, i) => dot.setAttribute("aria-pressed", String(i === active)));
      }
      listen(tiles, "scroll", updateDots, { passive: true });
      updateDots();
    }
    let stepFrame = 0,
      currentStep = -1;
    // Both sticky galleries share window scroll. Cache layout until a resize
    // or a new intersection instead of flushing style during every scroll event.
    let trackStart = 0, distance = 0;
    function measureTrack() {
      trackStart = track.getBoundingClientRect().top + window.scrollY;
      distance = track.clientHeight - panel.offsetHeight;
    }
    let panelTop = 0;
    function followSteps() {
      stepFrame = 0;
      if (!mobileSteps.matches) return;
      if (distance <= 0) return;
      const offset = window.scrollY + panelTop - trackStart;
      const progress = Math.max(0, Math.min(1, offset / distance));
      const index = Math.round(progress * (tiles.children.length - 1));
      if (index === currentStep) return;
      const card = tiles.children[index];
      tiles.scrollTo({
        left: card.offsetLeft - (tiles.clientWidth - card.offsetWidth) / 2,
        behavior: currentStep < 0 ? "instant" : "smooth",
      });
      currentStep = index;
    }
    function scheduleSteps() {
      if (mobileSteps.matches && !stepFrame) stepFrame = requestAnimationFrame(followSteps);
    }
    function resetSteps() {
      currentStep = -1;
      // On shorter displays let the heading scroll out while the cards remain visible.
      const gap = window.innerHeight - panel.offsetHeight;
      const top = Math.min(Math.max(102, gap / 2 + 42), gap - 12);
      panelTop = top;
      panel.style.setProperty("--step-top", top + "px");
      measureTrack();
      scheduleSteps();
    }
    listen(window, "scroll", scheduleSteps, { passive: true });
    listen(window, "resize", resetSteps);
    listen(mobileSteps, "change", resetSteps);
    cleanup.push(() => cancelAnimationFrame(stepFrame));
    const panelSize = new ResizeObserver(resetSteps);
    panelSize.observe(panel);
    panelSize.observe(track);
    panelSize.observe(page);
    const position = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        measureTrack();
        scheduleSteps();
      }
    });
    position.observe(track);
    cleanup.push(() => position.disconnect());
    cleanup.push(() => panelSize.disconnect());
    resetSteps();
  }
  const stage = $(".stage"),
    scene = $(".scene");

  // Live pipeline is a local illustration. It never reads a repository or sends a deployment.
  (() => {
    const hero = scene.closest(".hero"),
      hardware = scene.querySelector(".machine");
    const plates = scene.querySelector(".backplates");
    const orbit = scene.querySelector(".orbit");
    const find = (selector) => scene.querySelector(selector);
    const cards = Array.from(scene.querySelectorAll(".pipe-card"));
    const links = Array.from(scene.querySelectorAll(".pipeline-links g"), (g) => ({
      group: g,
      curve: g.querySelector("path"),
      pins: g.querySelectorAll("circle"),
    }));
    const logRows = Array.from(scene.querySelectorAll(".pipe-log .pipe-row"));
    const summary = find(".build-summary");
    const duration = find(".pipe-lapse"),
      meter = find(".pipe-meter div"),
      percent = find(".pipe-percent");
    const ready = find(".pipe-ready"),
      live = find(".pipe-state"),
      spark = find(".pipe-spark");

    const hash = find(".pipe-hash");
    const commits = [hash.textContent, "c83e1f2", "08d7b3a", "e924f61", "54b803d", "d52b91c"];
    const rows = logRows.map((row) => row.querySelector("time"));
    const seconds = rows.map((el) => parseInt(el.textContent, 10));
    const total = seconds.reduce((sum, n) => sum + n, 0);
    const cycle = 12600,
      buildAt = 1200,
      containerAt = 6000,
      liveAt = 8400;
    let phase = -1,
      lastLogPhase = -1,
      buildTime = -1,
      progress = -1,
      commit = -1,
      resetting = false;

    function advance(clock, still) {
      const ms = still ? 10000 : clock % cycle;
      const next =
        ms < buildAt ? 0 : ms < containerAt ? 1 : ms < liveAt ? 2 : ms < liveAt + 1050 ? 3 : 4;
      const current = Math.floor(clock / cycle) % commits.length;
      const fading = ms > cycle - 240;
      if (fading !== resetting) {
        resetting = fading;
        scene.classList.toggle("pipe-reset", fading);
      }
      if (commit !== current) {
        commit = current;
        hash.textContent = commits[current];
      }
      if (next !== phase) {
        phase = next;
        cards.forEach((card, i) => {
          const state = i < phase ? "done" : i === phase ? "active" : "waiting";
          links[i].group.dataset.state = card.dataset.state = state;
        });
        live.textContent = phase === 4 ? "Live" : phase === 3 ? "Deploying" : "Idle";
        spark.style.opacity = phase >= 3 ? "1" : ".15";
      }

      // Compress the example build into the same time window on each pass.
      const built = Math.max(
        0,
        Math.min(total, Math.floor((total * (ms - buildAt)) / (containerAt - buildAt))),
      );
      if (built !== buildTime || phase !== lastLogPhase) {
        buildTime = built;
        lastLogPhase = phase;
        duration.textContent = built + "s";
        summary.textContent =
          phase === 0
            ? "Queued"
            : phase > 1
              ? "Build complete"
              : built < seconds[0]
                ? "Installing"
                : built < seconds[0] + seconds[1]
                  ? "Building app"
                  : "Uploading";
        let start = 0;
        logRows.forEach((row, i) => {
          const t = built - start,
            done = t >= seconds[i],
            running = phase === 1 && t >= 0 && !done;
          row.classList.toggle("pipe-pending", !done);
          row.classList.toggle("pipe-running", running);
          rows[i].textContent = done ? seconds[i] + "s" : running ? t + "s" : "–";
          start += seconds[i];
        });
      }

      const fraction = Math.min(1, Math.max(0, (ms - containerAt) / (liveAt - containerAt - 220)));
      const value = fraction >= 1 ? 100 : Math.floor(100 * fraction * (1.4 - 0.4 * fraction));
      if (progress !== value) {
        progress = value;
        meter.style.transform = "scaleX(" + value / 100 + ")";
        percent.textContent = value + "%";
        ready.textContent = value === 100 ? "Ready" : value === 0 ? "Queued" : "Building";
      }
    }

    // Cache layout only on resize. Motion, cable paths and their pins share one coordinate space.
    let w = 0,
      h = 0,
      points = [],
      strength = 1,
      frame = 0,
      last = 0,
      elapsed = 9700;
    let tx = 0,
      ty = 0,
      x = 0,
      y = 0,
      visible = true,
      dirty = true;
    const fine = matchMedia("(hover:hover) and (pointer:fine)");
    const round = (value) => Math.round(value * 10) / 10;
    let lift = 0, mobileCards = false;
    function measure() {
      const bounds = stage.getBoundingClientRect();
      w = bounds.width;
      h = bounds.height;
      strength = Math.min(1, w / 600);
      const box = hardware.getBoundingClientRect();
      mobileCards = window.innerWidth <= 720;
      // Reserve room for the bottom cards, including their small floating movement.
      const sceneEnd = bounds.bottom - page.getBoundingClientRect().top;
      stage.style.setProperty("--card-lift", Math.max(0, sceneEnd + 15 - window.innerHeight) + "px");
      const sockets = [
        [0.26, 0.236],
        [0.759, 0.167],
        [0.165, 0.57],
        [0.826, 0.57],
      ];
      const joints = [0.38, 0.66, 0.32, 0.77];
      points = cards.map((panel, i) => {
        const px = panel.offsetLeft + panel.offsetWidth * joints[i];
        const py = panel.offsetTop + (i < 2 ? panel.offsetHeight : 0);
        const [u, v] = sockets[i];
        const r = Math.max(2.65, Math.min(4.4, w * 0.0069));
        for (const pin of links[i].pins) pin.setAttribute("r", r);
        // Measure the socket at rest even if a resize lands midway through the float.
        return [
          px,
          py,
          box.left - bounds.left + box.width * u,
          box.top - bounds.top - lift + box.height * v,
        ];
      });
      // Keep each animated SVG's paint area local, with room for float and glow.
      points.forEach(([ax, ay, bx, by], i) => {
        const svg = links[i].group.ownerSVGElement;
        const left = Math.floor(Math.min(ax, bx)) - 28;
        const top = Math.floor(Math.min(ay, by)) - 28;
        const width = Math.ceil(Math.abs(ax - bx)) + 56;
        const height = Math.ceil(Math.abs(ay - by)) + 56;
        Object.assign(svg.style, { left: left + "px", top: top + "px", width: width + "px", height: height + "px" });
        svg.setAttribute("viewBox", [left, top, width, height].join(" "));
      });
      dirty = false;
    }
    function position(el, dx, dy) {
      const value = round(dx) + "px " + round(dy) + "px";
      if (el.style.translate !== value) el.style.translate = value;
    }
    function cable(link, ax, ay, bx, by) {
      const d = by - ay;
      const path =
        "M" +
        round(ax) +
        " " +
        round(ay) +
        " C" +
        round(ax) +
        " " +
        round(ay + d * 0.88) +
        " " +
        round(bx) +
        " " +
        round(by - d * 0.76) +
        " " +
        round(bx) +
        " " +
        round(by);
      if (link.path === path) return;
      link.path = path;
      link.curve.setAttribute("d", path);
      // Most endpoints only move vertically. Avoid invalidating unchanged SVG attributes.
      const x1 = round(ax), y1 = round(ay), x2 = round(bx), y2 = round(by);
      if (link.x1 !== x1) link.pins[0].setAttribute("cx", link.x1 = x1);
      if (link.y1 !== y1) link.pins[0].setAttribute("cy", link.y1 = y1);
      if (link.x2 !== x2) link.pins[1].setAttribute("cx", link.x2 = x2);
      if (link.y2 !== y2) link.pins[1].setAttribute("cy", link.y2 = y2);
    }
    function paint(now) {
      frame = 0;
      if (dirty) measure();
      const dt = last ? Math.min(48, now - last) : 16;
      last = now;
      const still = reduced.matches;
      if (!still) elapsed += dt;
      advance(elapsed, still);
      const t = elapsed / 1000;
      const damp = 1 - Math.exp(-dt / 135);
      x = still ? 0 : x + (tx - x) * damp;
      y = still ? 0 : y + (ty - y) * damp;
      const amp = still ? 0 : strength;
      lift = round(Math.sin((t * Math.PI) / 2.8) * 7 * amp);
      position(hardware, 0, lift);

      const cardMotion = mobileCards ? 0 : amp;
      position(plates, -x * 7.5 * cardMotion, -y * 6 * cardMotion);
      position(orbit, -x * 11 * amp, -y * 8 * amp);
      cards.forEach((panel, i) => {
        const [ax, ay, bx, by] = points[i];
        const mx = x * (i % 2 ? 4 : 5.9) * cardMotion;
        const my =
          (y * (i % 2 ? 3 : 4.5) + Math.sin(t * (1.02 + i * 0.06) + i * 1.6) * 2.7) * cardMotion;
        position(panel, mx, my);
        if (i < 2) cable(links[i], ax + mx, ay + my, bx, by + lift);
        else cable(links[i], bx, by + lift, ax + mx, ay + my);
      });
      if (!still) schedule();
    }
    function schedule() {
      if (!frame && visible && !document.hidden) frame = requestAnimationFrame(paint);
    }
    function resize() {
      dirty = true;
      schedule();
    }
    function reset() {
      tx = 0;
      ty = 0;
      schedule();
    }
    function activity() {
      const stopped = !visible || document.hidden;
      scene.classList.toggle("pipe-sleep", stopped);
      if (stopped) {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        last = 0;
        tx = ty = 0;
      } else {
        resize();
      }
    }
    listen(
      hero,
      "pointermove",
      (e) => {
        if (!fine.matches || e.pointerType !== "mouse" || reduced.matches) return;
        const { left, top, width, height } = scene.getBoundingClientRect();
        tx = Math.max(-1, Math.min(1, (2 * (e.clientX - left)) / width - 1));
        ty = Math.max(-1, Math.min(1, (2 * (e.clientY - top)) / height - 1));
        schedule();
      },
      { passive: true },
    );
    listen(hero, "pointerleave", reset);
    listen(window, "blur", reset);
    listen(document, "visibilitychange", activity);
    listen(reduced, "change", reset);
    listen(fine, "change", reset);
    if ("ResizeObserver" in window) {
      const sizes = new ResizeObserver(resize);
      cleanup.push(() => sizes.disconnect());
      [stage, hardware, hero, ...cards].forEach((el) => sizes.observe(el));
    }
    if ("IntersectionObserver" in window) {
      const visibility = new IntersectionObserver(
        (records) => {
          visible = records[records.length - 1].isIntersecting;
          activity();
        },
        { rootMargin: "48px" },
      );
      visibility.observe(scene);
      cleanup.push(() => visibility.disconnect());
    }
    listen(window, "resize", resize);
    listen(window, "orientationchange", resize);
    cleanup.push(() => {
      visible = false;
      cancelAnimationFrame(frame);
    });
    paint(performance.now());
  })();

  if ("IntersectionObserver" in window && !reduced.matches) {
    const reveal = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.remove("await-reveal");
            entry.target.classList.add("appear");
            reveal.unobserve(entry.target);
          }
        }),
      { rootMargin: "0px 0px -4% 0px", threshold: 0.06 },
    );
    cleanup.push(() => {
      reveal.disconnect();
      page.querySelectorAll(".await-reveal").forEach(node => node.classList.remove("await-reveal"));
    });
    // Read all bounds before changing any reveal classes.
    const belowFold = $$(".reveal").filter(
      node => node.getBoundingClientRect().top > window.innerHeight * 0.96,
    );
    for (const node of belowFold) {
      if (node.matches(".reveal")) node.classList.add("await-reveal");
      reveal.observe(node);
    }
  }
  const steps = [
    [
      "Connect repository",
      "Import your GitHub repository and select a branch. To build on push, enable auto-deploy and configure the GitHub webhook for DeployLane.",
    ],
    [
      "Build & test",
      "Set the build command and output folder for your app. The build installs dependencies, runs your checks and prepares the files.",
    ],
    [
      "Deploy",
      "Once the build succeeds, DeployLane publishes its output. Follow the release in the deployment log.",
    ],
    [
      "Go live",
      "Open the live URL and check your app. If an update goes wrong, restore the last working deployment from the dashboard.",
    ],
  ];
  const projects = ["LaunchPad", "WebApp", "FieldNotes"];
  const revisions = ["a1b2c3d", "c83e1f2", "08d7b3a"];
  const durations = [32, 24, 29];
  const changedAt = [-120, -240, 0];
  const latency = [35, 39, 37, 44, 41, 51, 42, 45, 36, 40, 39, 49, 44, 53, 40, 43, 39, 48, 42];
  let tick = 0,
    latest = 2,
    building = 2,
    tab = 0;
  const stages = ["Installing", "Installing", "Building", "Building", "Uploading"];
  const elapsedBuild = () =>
    Math.floor((durations[latest] * (tick - changedAt[latest])) / stages.length);
  function activityText(i) {
    const age = tick - changedAt[i];
    if (building === i) return stages[age] + " · " + elapsedBuild() + "s";
    const when = age < 2 ? "now" : age < 60 ? age + "s ago" : Math.floor(age / 60) + "m ago";
    return (restored.has(i) ? "Rolled back" : "Deployed") + " · " + when;
  }
  const deploymentIds = [42, 28, 41];
  const repositories = ["launch-pad", "web-app", "field-notes"];
  const sidebar = $$(".sidebar button");
  sidebar.forEach((button) => {
    const label = button.textContent.trim();
    button.title = label;
    button.setAttribute("aria-label", label);
    button.dataset.compact = label === "Deployments" ? "Deploys" : label;
  });
  const screenArea = $("#screen");
  const restored = new Set();
  function projectDetails(i) {
    return (
      row("Deployment", "#" + deploymentIds[i]) +
      row("Revision", revisions[i]) +
      row("Build time", i === building ? "In progress" : durations[i] + "s") +
      (i === building || restored.has(i) ? "" : action("Roll back to 54b803d", "rollback", true))
    );
  }
  function restoreProject() {
    restored.add(project);
    revisions[project] = "54b803d";
    changedAt[project] = tick;
    showScreen(sidebar.findIndex((b) => b.getAttribute("aria-pressed") === "true"));
    render(
      "Rollback complete",
      "<p>" +
        projects[project] +
        " now uses revision 54b803d in the demo workspace.</p>" +
        action("Open workspace", "workspace"),
    );
  }
  function showScreen(index) {
    tab = index;
    sidebar.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
    $("#screen-title").textContent = sidebar[index].textContent.trim();
    const title = (t) => "<h3>" + t + "</h3>";
    const item = (icon, t) =>
      '<div class="project"><svg class="icon" aria-hidden="true"><use href="#i-' +
      icon +
      '"/></svg>' +
      t +
      "</div>";
    const rows = projects
      .map((name, i) => {
        return (
          '<button class="project" data-project="' +
          i +
          '"><svg aria-hidden="true" class="icon"><use href="#i-gh"/></svg><b>' +
          name +
          "</b><small></small>" +
          (index === 1 ? '<span class="revision"></span>' : "") +
          '<span class="state"></span></button>'
        );
      })
      .join("");
    const counters =
      '<div class="counters"><div class="metric">Projects<b>3</b></div><div class="metric">Live<b>2</b></div><div class="metric">Building<b>1</b></div></div>';
    const usage = `
      <div class="usage">
        <span>Bandwidth<b></b></span><span>p95 latency<b></b></span>
        <svg viewBox="7 0 130 29" preserveAspectRatio="none" role="img" aria-label="Recent p95 latency">
          <defs><linearGradient id="demo-latency" x2="0" y2="1">
            <stop stop-color="currentColor" stop-opacity=".32"/>
            <stop offset="1" stop-color="currentColor" stop-opacity="0"/>
          </linearGradient></defs>
          <path d="M7 8H137M7 18H137M7 28H137" stroke="currentColor" opacity=".14" stroke-dasharray="2 2"/>
          <g>
            <polygon fill="url(#demo-latency)"/>
            <polyline fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2" vector-effect="non-scaling-stroke"/>
            <circle cx="126" r="2.5" fill="currentColor"/>
          </g>
        </svg>
      </div>`;
    const panels = [
      counters +
        '<div class="demo-heading"><h3>Recent activity</h3><button type="button" data-history>View all →</button></div>' +
        rows +
        usage,
      title("Projects") + '<div class="repo-grid">' + rows + "</div>" + usage,
      title("Production history") + rows,
      title("") + '<pre class="logs"></pre>' + usage,
      title("Members") + item("users", "Maya Chen · Owner") + item("users", "Alex Lee · Developer"),
      title("Workspace settings") +
        item("gh", "Git provider · GitHub") +
        item("box", "Production branch · main") +
        '<button class="project" data-open="docs">Deployment guide →</button>',
    ];
    screenArea.innerHTML = panels[index];
    updateWorkspace(true);
  }

  // Patch only changing values so the focused project and active tab stay intact.
  function updateWorkspace(initial = false) {
    if (tab > 3) return;
    const set = (node, value) => {
      if (node.textContent !== String(value)) node.textContent = value;
    };
    const busy = building >= 0;
    if (tab === 0) {
      const metrics = $$("#screen .metric b");
      set(metrics[1], projects.length - Number(busy));
      set(metrics[2], Number(busy));
    }
    const buttons = $$("#screen [data-project]");
    for (const button of buttons) {
      const i = Number(button.dataset.project);
      const badge = button.querySelector(".state");
      const pending = building === i;
      badge.classList.toggle("wait", pending);
      const status = pending ? "Building" : "✓ Live";
      if (!initial && badge.textContent !== status && !reduced.matches) {
        badge.animate(
          [
            { transform: "scale(.85)", opacity: 0.45 },
            { transform: "scale(1)", opacity: 1 },
          ],
          { duration: 360 },
        );
      }
      set(badge, status);
      const label = button.querySelector("small");
      if (tab === 1) {
        set(label, "demo/" + repositories[i]);
        set(button.querySelector(".revision"), "main · " + revisions[i]);
      } else if (tab === 2) {
        set(label, revisions[i] + " · " + (pending ? elapsedBuild() : durations[i]) + "s");
      } else set(label, "#" + deploymentIds[i] + " · " + activityText(i));
    }
    if ((tab === 0 || tab === 2) && !buttons.includes(document.activeElement)) {
      const ordered = [...buttons].sort(
        (a, b) => changedAt[b.dataset.project] - changedAt[a.dataset.project],
      );
      if (ordered.some((button, i) => button !== buttons[i])) {
        const end = buttons.at(-1).nextSibling;
        ordered.forEach((button) => screenArea.insertBefore(button, end));
        if (!initial && !reduced.matches) {
          ordered[0].animate(
            [
              { opacity: 0.55, transform: "translateY(6px)" },
              { opacity: 1, transform: "none" },
            ],
            { duration: 380, easing: "ease-out" },
          );
        }
      }
    }
    if (tab === 3) {
      set($("#screen h3"), "Build log · " + projects[latest]);
      const duration = durations[latest];
      const lines = [
        [0, "git checkout " + revisions[latest]],
        [1, "npm ci"],
        [2, "npm run build"],
        [4, "Uploading dist/"],
        [5, "Published to us-east-1"],
      ];
      set(
        $("#screen .logs"),
        lines
          .filter(([step]) => !busy || step <= tick - changedAt[latest])
          .map(
            ([step, label]) =>
              "00:" +
              String(Math.floor((duration * step) / stages.length)).padStart(2, "0") +
              "  " +
              label,
          )
          .join("\n"),
      );
    }
    const chart = $("#screen .usage svg");
    if (!chart) return;
    const [bandwidth, response] = $$("#screen .usage b");
    set(bandwidth, (12.4 + tick * 0.018).toFixed(1) + " GB");
    set(response, latency.at(-1) + " ms");
    const line = chart.querySelector("polyline");
    const dot = chart.querySelector("circle");
    const y = (ms) => (57 - ms) * 0.95;
    const points = latency.map((ms, i) => i * 7 + "," + y(ms)).join(" ");
    line.setAttribute("points", points);
    chart.querySelector("polygon").setAttribute("points", "0,29 " + points + " 126,29");
    dot.setAttribute("cy", y(latency.at(-1)));
    if (!initial && !reduced.matches) {
      chart.querySelector("g").animate([{ transform: "translateX(7px)" }, { transform: "translateX(0)" }], {
        duration: 650,
        easing: "ease-out",
      });
    }
  }

  function tickWorkspace() {
    if ($("#popup").open) return;
    tick++;
    if (building >= 0 && tick - changedAt[building] >= stages.length) {
      changedAt[building] = tick;
      building = -1;
    } else if (building < 0 && tick - changedAt[latest] >= 4) {
      latest = building = (latest + 1) % projects.length;
      restored.delete(latest);
      changedAt[latest] = tick;
      deploymentIds[latest]++;
      revisions[latest] = Math.random().toString(16).slice(2, 9);
    }
    latency.shift();
    latency.push(34 + Math.floor(Math.random() * 16) + (building >= 0 ? 4 : 0));
    updateWorkspace();
  }
  let dashboardTimer,
    dashboardVisible = false;
  function scheduleWorkspace() {
    clearInterval(dashboardTimer);
    if (dashboardVisible && !document.hidden && !reduced.matches)
      dashboardTimer = setInterval(tickWorkspace, 1000);
  }
  const dashboardObserver = new IntersectionObserver(([entry]) => {
    dashboardVisible = entry.isIntersecting;
    scheduleWorkspace();
  });
  dashboardObserver.observe($(".console"));
  listen(document, "visibilitychange", scheduleWorkspace);
  listen(reduced, "change", scheduleWorkspace);
  cleanup.push(() => {
    dashboardObserver.disconnect();
    clearInterval(dashboardTimer);
  });

  sidebar.forEach((button, i) => (button.onclick = () => showScreen(i)));
  listen(screenArea, "click", (event) => {
    if (event.target.closest("[data-history]")) {
      showScreen(2);
      sidebar[2].focus({ preventScroll: true });
    }
  });
  showScreen(0);

  // Preview actions use sample projects. No login, external deployment or form submission.
  const modal = $("#popup"),
    detail = $("#detail");
  let timer = 0,
    project = 0,
    branch = "main";
  const action = (label, view, secondary = false) =>
    '<button class="btn ' +
    (secondary ? "lane-outline" : "fill") +
    '" data-open="' +
    view +
    '">' +
    label +
    "</button>";
  const row = (label, value) => '<div class="item">' + label + "<small>" + value + "</small></div>";
  function render(title, html) {
    clearTimeout(timer);
    detail.innerHTML = '<h2 id="modal-title" tabindex="-1">' + title + "</h2>" + html;
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
    if (!detail.querySelector("#log")) $("#modal-title").focus({ preventScroll: true });
  }
  $("#dismiss").onclick = () => modal.close();
  listen(modal, "click", (e) => {
    if (e.target === modal) modal.close();
  });
  listen(modal, "close", () => clearTimeout(timer));
  function stepPanel(i) {
    render(
      steps[i][0],
      "<p>" +
        steps[i][1] +
        "</p>" +
        (i === 3
          ? action("Try a demo deployment", "start")
          : '<button class="btn fill" data-step="' +
            (i + 1) +
            '">Next · ' +
            steps[i + 1][0] +
            "</button>") +
        action("All steps", "docs", true),
    );
  }
  function projectPanel(i) {
    project = i;
    render(
      projects[i],
      '<p class="notice">Sample project · ' +
        activityText(i) +
        "</p>" +
        row("Repository", repositories[i]) +
        row("Branch", "main") +
        row("Build command", "npm run build") +
        row("Output", "dist") +
        projectDetails(i) +
        action("Run demo deployment", "setup"),
    );
  }
  const pushExample = `
    <p>For a connected repo with auto-deploy and a GitHub webhook enabled, push to the branch you selected. This example uses <code>main</code> on <code>origin</code>.</p>
    <div class="push-example">
      <code>git push origin main</code>
      <button type="button" data-copy-command>Copy</button>
    </div>
    <span class="copy-feedback" role="status"></span>`;
  const pages = {
    about: [
      "About DeployLane",
      "DeployLane takes your app from a GitHub push to a live URL. Review builds and manage deployments from one workspace.",
      action("Explore the workspace", "workspace"),
    ],
    blog: [
      "Your first deployment",
      "Start with a repository and pick a branch. Check the build command, watch the build log, then open the release URL. Keep the previous successful build handy for rollbacks.",
      action("Read the guide", "docs"),
    ],

    changes: [
      "What’s new",
      "The homepage now supports light and dark themes, remembers your preference, and respects reduced motion. Explore the sample projects in the interactive dashboard.",
      action("Open dashboard", "workspace"),
    ],
    terms: [
      "Preview terms",
      "This is a design demo with simulated project data. It does not deploy real software, connect to accounts or make purchases.",
    ],
    privacy: [
      "Privacy in this demo",
      "The deployment preview uses sample data. Sign in opens the account flow. Newsletter signup opens your email app.",
    ],
    api: [
      "Deploy with Git",
      "Run this command from your local repository to publish your commits.",
      pushExample + action("Read the guide", "docs"),
    ],

    get status() {
      return [
        "Project status",
        "Sample workspace. Select a project to see its latest build.",
        projects
          .map(
            (name, i) =>
              '<button class="item" data-project="' +
              i +
              '">' +
              name +
              "<small>" +
              activityText(i) +
              "</small></button>",
          )
          .join(""),
      ];
    },
  };
  function openPanel(view) {
    if (pages[view]) {
      const [title, text, extra = ""] = pages[view];
      render(title, "<p>" + text + "</p>" + extra);
      return;
    }
    if (view === "rollback") {
      restoreProject();
      return;
    }
    if (view === "workspace") {
      showScreen(0);
      modal.close();
      location.hash = "features";
      $("#features").scrollIntoView();
      return;
    }
    if (view === "docs") {
      render(
        "Deployment guide",
        pushExample +
          steps
            .map(
              ([title], i) =>
                '<button class="item" data-step="' +
                i +
                '">0' +
                (i + 1) +
                " &nbsp; " +
                title +
                ' <svg aria-hidden="true" class="icon i-arrow"><use href="#i-arrow"></use></svg></button>',
            )
            .join("") +
          action("Try a demo deployment", "start"),
      );
      return;
    }
    if (view === "start" || view === "github") {
      render(
        view === "github" ? "Connect GitHub" : "Start deploying",
        (view === "github"
          ? '<p>Import a repository from your GitHub account or explore the demo below.</p><button class="btn fill" data-route="deploy">Import from GitHub →</button><p>Sample repositories · No account access</p>'
          : "<p>Choose a sample GitHub repository to try a deployment. This demo won’t access your account.</p>") +
          repositories
            .map(
              (repo, i) =>
                '<button class="item" data-repo="' +
                i +
                '"><span><svg aria-hidden="true" class="icon i-gh"><use href="#i-gh"></use></svg> &nbsp; ' +
                repo +
                '</span><small>Import <svg aria-hidden="true" class="icon i-arrow"><use href="#i-arrow"></use></svg></small></button>',
            )
            .join(""),
      );
      return;
    }
    if (view === "setup") {
      render(
        "Configure build",
        row("Sample repository", repositories[project]) +
          '<label for="branch">Branch</label><select id="branch"><option>main</option><option>staging</option></select>' +
          row("Build command", "<code>npm run build</code>") +
          row("Output directory", "dist") +
          action("Run demo deployment", "run") +
          action("Change repository", "start", true),
      );
      return;
    }
    if (view === "run") {
      branch = $("#branch").value;
      render(
        "Deploying " + projects[project],
        "<p>Demo build · " + branch + '</p><div role="status" id="log"></div>',
      );
      let i = 0;
      function update() {
        if (!modal.open || !$("#log")) return;
        $("#log").insertAdjacentHTML(
          "beforeend",
          row(
            ["Repository connected", "Build completed", "App deployed", "Live"][i],
            '<b class="good">✓</b>',
          ),
        );
        if (++i < 4) timer = setTimeout(update, reduced.matches ? 60 : 620);
        else {
          $("#modal-title").textContent = "Demo complete";
          detail.insertAdjacentHTML(
            "beforeend",
            '<p class="notice">Simulated deployment only. No public URL was created.</p>' +
              action("Open workspace", "workspace") +
              action("Try another repository", "start", true),
          );
        }
      }
      update();
    }
  }
  listen(page, "click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-copy-command")) {
      const command = b.previousElementSibling.textContent;
      const feedback = detail.querySelector(".copy-feedback");
      navigator.clipboard?.writeText(command).then(
        () => { feedback.textContent = "Command copied."; },
        () => { feedback.textContent = "Select the command to copy it manually."; },
      );
      if (!navigator.clipboard) feedback.textContent = "Select the command to copy it manually.";
      return;
    }
    if (b.dataset.route) {
      route(b.dataset.route);
      return;
    }
    const { step, open, repo, project: projectId, share } = b.dataset;
    if (step !== undefined) stepPanel(Number(step));
    if (open) openPanel(open);
    if (repo !== undefined) {
      project = Number(repo);
      openPanel("setup");
    }
    if (projectId !== undefined) projectPanel(Number(projectId));
    if (share) shareLink(share);
  });
  if (location.hash === "#docs") openPanel("docs");
  $("#newsletter").onsubmit = (e) => {
    e.preventDefault();
    const address = $("#email").value.trim();
    location.href =
      "mailto:hello@deploylane.online?subject=Subscribe%20to%20DeployLane%20updates&body=" +
      encodeURIComponent("Please add " + address + " to the DeployLane updates list.");
    $("#newsletter output").textContent = "Send the draft to finish. No email app? Request updates at hello@deploylane.online.";
  };
  let toastTimer;
  function toast(message) {
    clearTimeout(toastTimer);
    $("#toast").textContent = message;
    toastTimer = setTimeout(() => ($("#toast").textContent = ""), 3400);
  }
  async function shareLink(service) {
    if (location.protocol === "file:") {
      toast("Share the HTML file directly from your device.");
      return;
    }
    const url = location.origin + location.pathname;
    if (service === "copy") {
      try {
        await navigator.clipboard.writeText(url);
        toast("Link copied.");
      } catch {
        window.prompt("Copy this link", url);
      }
      return;
    }
    const base =
      service === "x"
        ? "https://twitter.com/intent/tweet?url="
        : "https://www.linkedin.com/sharing/share-offsite/?url=";
    window.open(base + encodeURIComponent(url), "_blank", "noopener,noreferrer");
  }

  return () => {
    cleanup.forEach((fn) => fn());
    clearTimeout(timer);
    clearTimeout(toastTimer);
    [favicon.href, favicon.type, meta.content] = original;
  };
}
