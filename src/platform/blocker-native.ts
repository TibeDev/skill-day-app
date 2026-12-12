import { registerPlugin } from "@capacitor/core";
import type { BlockerPermissions, BlockerSettingsTarget } from "./types";

export type NativeBlockerConfig = {
  enabled: boolean;
  screenTimeLimitMinutes: number;
  packages: string[];
  taskTitle: string;
  taskDate: string;
  taskComplete: boolean;
};

export type NativeBlockerStatus = BlockerPermissions & {
  blocked: boolean;
  screenTimeMinutes: number;
  screenTimeLimitMinutes: number;
};

export interface BlockerNativePlugin {
  setConfig(config: NativeBlockerConfig): Promise<NativeBlockerStatus>;
  startMonitoring(): Promise<NativeBlockerStatus>;
  stopMonitoring(): Promise<NativeBlockerStatus>;
  getStatus(): Promise<NativeBlockerStatus>;
  isTaskCompleteToday(): Promise<{ complete: boolean }>;
  openSettings(options: { target: BlockerSettingsTarget }): Promise<void>;
  openApp(): Promise<void>;
}

export const BlockerNative = registerPlugin<BlockerNativePlugin>("Blocker");
