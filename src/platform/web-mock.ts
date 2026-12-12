import type { BlockerPort, BlockerState, ClipboardPort, Platform, StoragePort } from "./types";
import { shouldBlock } from "../domain/deadline";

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

export const webBlocker: BlockerPort = {
  async apply({ config, taskComplete, deadlineISO }): Promise<BlockerState> {
    if (!config.enabled) {
      return { status: "disabled", native: false, mechanism: "deadline" };
    }
    if (!deadlineISO) {
      return { status: "ok", native: false, mechanism: "deadline" };
    }
    const blocking = shouldBlock(
      { status: taskComplete ? "passed" : "todo", deadlineISO },
      config,
    );
    return {
      status: blocking ? "blocking" : "ok",
      native: false,
      mechanism: "deadline",
    };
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
  return { kind: "web", storage: webStorage, blocker: webBlocker, clipboard: webClipboard };
}
