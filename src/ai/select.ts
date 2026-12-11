import type { AiSettings } from "../domain/schemas";
import { platform } from "../platform";
import { createCliProvider, isCliConfigured } from "./cli";
import { createTauriProvider, isApiConfigured } from "./tauri";
import type { AiProvider } from "./types";

export function selectProvider(settings: AiSettings): AiProvider | null {
  if (platform.kind !== "tauri") return null;
  if (settings.mode === "api" && isApiConfigured(settings)) {
    return createTauriProvider(settings);
  }
  if (settings.mode === "acp" && isCliConfigured(settings)) {
    return createCliProvider(settings);
  }
  return null;
}
