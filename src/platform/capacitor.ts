import { Preferences } from "@capacitor/preferences";
import { Clipboard } from "@capacitor/clipboard";
import type { ClipboardPort, Platform, StoragePort } from "./types";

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

const clipboard: ClipboardPort = {
  async read() {
    const { value } = await Clipboard.read();
    return value;
  },
  async write(value) {
    await Clipboard.write({ string: value });
  },
};

export function createCapacitorPlatform(): Platform {
  return { kind: "capacitor", storage, clipboard };
}
