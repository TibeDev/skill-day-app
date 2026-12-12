import type { BlockConfig } from "../domain/schemas";

export type PlatformKind = "capacitor" | "web";

export interface StoragePort {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export type BlockerState = {
  status: "ok" | "blocking" | "disabled";
  native: boolean;
  screenTimeMinutes?: number;
  screenTimeLimitMinutes?: number;
};

export type BlockerPermissions = {
  usageAccess: boolean;
  overlay: boolean;
  notifications: boolean;
  monitoring: boolean;
};

export type BlockerSettingsTarget = "usage" | "overlay" | "notifications";

export interface BlockerPort {
  apply(
    config: BlockConfig,
    taskComplete: boolean,
    deadlineISO?: string,
    taskTitle?: string,
    taskDate?: string,
  ): Promise<BlockerState>;
  permissions?(): Promise<BlockerPermissions>;
  openSettings?(target: BlockerSettingsTarget): Promise<void>;
}

export interface ClipboardPort {
  read(): Promise<string>;
  write(value: string): Promise<void>;
}

export interface Platform {
  kind: PlatformKind;
  storage: StoragePort;
  blocker: BlockerPort;
  clipboard: ClipboardPort;
}
