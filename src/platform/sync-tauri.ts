import { invoke } from "@tauri-apps/api/core";

export type SyncPhase = "idle" | "listening" | "served" | "expired";

export type SyncQr = {
  payload: string;
  url: string;
  expiresAt: number;
  publicKey: string;
};

export type SyncStatus = {
  status: SyncPhase;
  url?: string;
  expiresAt?: number;
  publicKey?: string;
};

export function startSync(packageJson: string, deviceId: string): Promise<SyncQr> {
  return invoke<SyncQr>("sync_start", { packageJson, deviceId });
}

export function syncStatus(): Promise<SyncStatus> {
  return invoke<SyncStatus>("sync_status");
}

export function stopSync(): Promise<void> {
  return invoke("sync_stop");
}
