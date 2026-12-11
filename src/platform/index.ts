import { Capacitor } from "@capacitor/core";
import type { Platform, PlatformKind } from "./types";
import { createWebPlatform } from "./web-mock";
import { createTauriPlatform } from "./tauri";
import { createCapacitorPlatform } from "./capacitor";

export function detectPlatformKind(): PlatformKind {
  if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
    return "tauri";
  }
  if (typeof window !== "undefined" && Capacitor.isNativePlatform()) {
    return "capacitor";
  }
  return "web";
}

export function createPlatform(kind = detectPlatformKind()): Platform {
  if (kind === "tauri") return createTauriPlatform();
  if (kind === "capacitor") return createCapacitorPlatform();
  return createWebPlatform();
}

export const platform = createPlatform();

export type { Platform, PlatformKind } from "./types";
