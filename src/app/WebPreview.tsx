import { DesktopApp } from "./DesktopApp";
import { MobileApp } from "./MobileApp";

export function WebPreview() {
  const role = new URLSearchParams(window.location.search).get("role");
  return role === "mobile" ? <MobileApp /> : <DesktopApp />;
}
