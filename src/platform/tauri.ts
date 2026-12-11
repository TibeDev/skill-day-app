import type { BlockerPort, Platform, StoragePort } from "./types";
import { webBlocker } from "./web-mock";

const PREFIX = "skillday.";

const storage: StoragePort = {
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

export const tauriBlocker: BlockerPort = {
  async apply(config, taskComplete, deadlineISO) {
    const state = await webBlocker.apply(config, taskComplete, deadlineISO);
    return { ...state, native: false };
  },
};

export function createTauriPlatform(): Platform {
  return { kind: "tauri", storage, blocker: tauriBlocker };
}
