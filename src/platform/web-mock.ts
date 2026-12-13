import type { ClipboardPort, Platform, StoragePort } from "./types";

const PREFIX = "skillday.";

export const webStorage: StoragePort = {
  async get(key) {
    return window.localStorage.getItem(PREFIX + key);
  },
  async set(key, value) {
    window.localStorage.setItem(PREFIX + key, value);
  },
  async remove(key) {
    window.localStorage.removeItem(PREFIX + key);
  },
};

export const webClipboard: ClipboardPort = {
  async read() {
    return navigator.clipboard.readText();
  },
  async write(value) {
    await navigator.clipboard.writeText(value);
  },
};

export function createWebPlatform(): Platform {
  return { kind: "web", storage: webStorage, clipboard: webClipboard };
}
