import { memo, useLayoutEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "@/stores/auth-store";
import { setupLanding } from "./setup";
import template from "./landing.html?raw";
import appliance from "./ApplianceMotion.svg?raw";

const content = { __html: template.replace("<!-- appliance -->", () => appliance) };

// Client-side navigation back from another app route.
export const LandingPage = memo(function LandingPage() {
  const root = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  useLayoutEffect(() => setupLanding(root.current!, navigate,
    () => useAuthStore.getState().status === "authenticated"), [navigate]);
  return <div ref={root} className="lane-site" id="top" dangerouslySetInnerHTML={content} />;
});
