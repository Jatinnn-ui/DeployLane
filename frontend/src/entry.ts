const page = document.querySelector<HTMLDivElement>("#root > .lane-site");
if (page && (location.pathname === "/" || page.classList.contains("subsite"))) {
  void import("./features/landing/start").then(({ start }) => start(page));
} else {
  if (/^\/login\/?$/.test(location.pathname)) {
    void import("./features/auth/LoginPage");
  } else if (!/^\/(r|invite)\//.test(location.pathname)) {
    void import("./components/layout/AppShell");
  }
  void import("./main");
}
