import type { BlockConfig } from "../domain/schemas";

export type PlatformKind = "tauri" | "capacitor" | "web";

export interface StoragePort {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export type BlockerState = {
  status: "ok" | "blocking" | "disabled";
  native: boolean;
};

export interface BlockerPort {
  apply(config: BlockConfig, taskComplete: boolean, deadlineISO?: string): Promise<BlockerState>;
}

export interface Platform {
  kind: PlatformKind;
  storage: StoragePort;
  blocker: BlockerPort;
}
