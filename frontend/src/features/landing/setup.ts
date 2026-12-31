import { captureReferralFromUrl } from "@/lib/referral";
import { mountArt } from "./art-root";
import { mountLanding } from "./interactions";

export function setupLanding(page: HTMLDivElement, navigate: (path: string) => void, signedIn: () => boolean) {
  captureReferralFromUrl();
  const dispose = mountLanding(page, (destination) => {
    switch (destination) {
      case "pricing":
        navigate("/pricing");
        break;
      case "signin":
        navigate(signedIn() ? "/dashboard" : "/login");
        break;
      case "deploy":
        navigate(signedIn() ? "/projects/import" : "/login");
        break;
      case "github":
        window.open("https://github.com/Jatinnn-ui/DeployLane", "_blank", "noopener,noreferrer");
        break;
      case "contact":
        window.location.href = "mailto:hello@deploylane.online";
        break;
    }
  });
  const stopArt = mountArt(page);
  const anchor = location.hash.slice(1);
  if (anchor) document.getElementById(anchor === "product" ? "how" : anchor)?.scrollIntoView();
  return () => {
    stopArt();
    dispose();
  };
}
