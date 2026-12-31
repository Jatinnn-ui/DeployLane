(() => {
  const template = document.getElementById("landing-page");
  if (location.pathname !== "/") {
    template.remove();
    return;
  }
  const page = template.content.firstElementChild;
  page.dataset.theme = document.documentElement.dataset.theme || "dark";
  template.replaceWith(template.content);
  // Handle input during the gap between parsing and module execution.
  const controller = new AbortController();
  page.addEventListener("landing-ready", () => controller.abort(), { once: true });
  page.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.id === "theme") {
      const next = page.dataset.theme === "dark" ? "light" : "dark";
      page.classList.add("switching");
      page.dataset.theme = next;
      try { localStorage.setItem("deploylane.theme", next); } catch {}
    } else {
      button.setAttribute("data-early-click", "");
    }
  }, { signal: controller.signal });
})();
