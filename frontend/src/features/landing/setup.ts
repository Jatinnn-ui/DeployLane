import { smoothWheel } from './smooth-wheel';
import { captureReferralFromUrl } from "@/lib/referral";
import { mountArt } from "./art-root";
import { mountLanding } from "./interactions";

export function setupLanding(page: HTMLDivElement, navigate: (path: string) => void, signedIn: () => boolean) {
  captureReferralFromUrl();
  const dispose = mountLanding(page, (destination) => {
    switch (destination) {
      case "pro":
      case "team":
        window.location.assign("/pricing#" + destination);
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
    }
  });
  const stopWheel = smoothWheel(page);
  const stopArt = mountArt(page);
  const anchor = location.hash.slice(1);
  if (anchor) document.getElementById(anchor === "product" ? "how" : anchor)?.scrollIntoView();
  return () => {
    stopWheel();
    stopArt();
    dispose();
  };
}
