import { setupLanding } from "./setup";

// The HTML already contains the full page. Attach behavior to those nodes
// without replacing them or waiting for the rest of the application.
export function start(page: HTMLDivElement) {
  let signedIn = () => false;
  setupLanding(page, path => window.location.assign(path), () => signedIn());
  page.dispatchEvent(new Event("landing-ready"));
  page.classList.remove("switching");
  for (const button of page.querySelectorAll<HTMLButtonElement>("[data-early-click]")) {
    button.removeAttribute("data-early-click");
    button.click();
  }
  // The homepage can attach its controls without waiting for React or the API.
  void import("@/stores/auth-store").then(({ useAuthStore }) => {
    signedIn = () => useAuthStore.getState().status === "authenticated";
    return useAuthStore.getState().bootstrap();
  });
}
