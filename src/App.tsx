import { detectPlatformKind } from "./platform";
import { DesktopApp } from "./app/DesktopApp";
import { MobileApp } from "./app/MobileApp";
import { WebPreview } from "./app/WebPreview";

export default function App() {
  const kind = detectPlatformKind();
  if (kind === "capacitor") return <MobileApp />;
  if (kind === "web") return <WebPreview />;
  return <DesktopApp />;
}
