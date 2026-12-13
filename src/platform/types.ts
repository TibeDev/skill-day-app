export type PlatformKind = "capacitor" | "web";

export interface StoragePort {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export interface ClipboardPort {
  read(): Promise<string>;
  write(value: string): Promise<void>;
}

export interface Platform {
  kind: PlatformKind;
  storage: StoragePort;
  clipboard: ClipboardPort;
}
