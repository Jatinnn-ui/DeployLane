import { start } from "./features/landing/start";

const page = document.querySelector<HTMLDivElement>("#root > .lane-site");
if (page && location.pathname === "/") {
  start(page);
} else {
  if (/^\/login\/?$/.test(location.pathname)) {
    void import("./features/auth/LoginPage");
  } else if (/^\/pricing\/?$/.test(location.pathname)) {
    void import("./features/landing/PricingPage");
  } else if (!/^\/(r|invite)\//.test(location.pathname)) {
    void import("./components/layout/AppShell");
  }
  void import("./main");
}
