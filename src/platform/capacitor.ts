import { Preferences } from "@capacitor/preferences";
import { Clipboard } from "@capacitor/clipboard";
import type { BlockerPort, ClipboardPort, Platform, StoragePort } from "./types";
import { BlockerNative } from "./blocker-native";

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
  async apply({ config, taskComplete, deadlineISO, taskTitle, taskDate }) {
    try {
      const hasTask = Boolean(deadlineISO && taskDate);
      await BlockerNative.setConfig({
        enabled: config.enabled && hasTask,
        screenTimeLimitMinutes: config.screenTimeLimitMinutes,
        packages: config.blockedPackages,
        taskTitle: taskTitle ?? "today's task",
        taskDate: taskDate ?? "",
        taskComplete,
      });
      if (config.enabled && hasTask) {
        await BlockerNative.startMonitoring();
      } else {
        await BlockerNative.stopMonitoring();
      }
      const status = await BlockerNative.getStatus();
      return {
        status: status.blocked ? "blocking" : config.enabled && hasTask ? "ok" : "disabled",
        native: true,
        mechanism: "screen-time",
        screenTimeMinutes: status.screenTimeMinutes,
        screenTimeLimitMinutes: status.screenTimeLimitMinutes,
      };
    } catch {
      try {
        await BlockerNative.stopMonitoring();
      } catch {}
      return { status: "error", native: true, mechanism: "screen-time" };
    }
  },
  async permissions() {
    const status = await BlockerNative.getStatus();
    return {
      usageAccess: status.usageAccess,
      overlay: status.overlay,
      notifications: status.notifications,
      monitoring: status.monitoring,
    };
  },
  async openSettings(target) {
    await BlockerNative.openSettings({ target });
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
  return { kind: "capacitor", storage, blocker: capacitorBlocker, clipboard };
}
