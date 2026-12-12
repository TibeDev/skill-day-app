import { Capacitor } from "@capacitor/core";
import type { Platform, PlatformKind } from "./types";
import { createWebPlatform } from "./web-mock";
import { createCapacitorPlatform } from "./capacitor";

export function detectPlatformKind(): PlatformKind {
  if (typeof window !== "undefined" && Capacitor.isNativePlatform()) {
    return "capacitor";
  }
  return "web";
}

export function createPlatform(kind = detectPlatformKind()): Platform {
  if (kind === "capacitor") return createCapacitorPlatform();
  return createWebPlatform();
}

export const platform = createPlatform();

export type { Platform, PlatformKind } from "./types";
