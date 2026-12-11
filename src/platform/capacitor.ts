import { Preferences } from "@capacitor/preferences";
import type { BlockerPort, Platform, StoragePort } from "./types";
import { webBlocker } from "./web-mock";

const storage: StoragePort = {
  async get(key) {
    const { value } = await Preferences.get({ key });
    return value;
  },
  async set(key, value) {
    await Preferences.set({ key, value });
  },
  async remove(key) {
    await Preferences.remove({ key });
  },
};

export const capacitorBlocker: BlockerPort = {
  async apply(config, taskComplete, deadlineISO) {
    const state = await webBlocker.apply(config, taskComplete, deadlineISO);
    return { ...state, native: false };
  },
};

export function createCapacitorPlatform(): Platform {
  return { kind: "capacitor", storage, blocker: capacitorBlocker };
}
