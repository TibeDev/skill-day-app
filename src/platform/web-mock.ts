import type { BlockerPort, BlockerState, ClipboardPort, Platform, StoragePort } from "./types";
import { shouldBlock } from "../domain/deadline";
import type { BlockConfig } from "../domain/schemas";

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
  async apply(config: BlockConfig, taskComplete: boolean, deadlineISO?: string): Promise<BlockerState> {
    if (!config.enabled) return { status: "disabled", native: false };
    if (!deadlineISO) return { status: "ok", native: false };
    const simulatedTask = {
      id: "simulated",
      date: "",
      difficulty: "easy" as const,
      title: "",
      objectives: [],
      steps: [],
      resources: [],
      estMinutes: 1,
      deadlineISO,
      kind: "quick" as const,
      spec: { summary: "", checklist: [] },
      status: taskComplete ? ("passed" as const) : ("todo" as const),
    };
    const blocking = shouldBlock(simulatedTask, config);
    return { status: blocking ? "blocking" : "ok", native: false };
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
