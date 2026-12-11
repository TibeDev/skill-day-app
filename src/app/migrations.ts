import type { StoragePort } from "../platform/types";
import { learnerProfileSchema, pairingSchema } from "../domain/schemas";
import type { Pairing } from "../domain/schemas";
import { STORAGE_KEYS, STORAGE_VERSION } from "./storageKeys";

export function parseStoredPairing(raw: string | null): Pairing | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    const candidate = {
      deviceId: value.deviceId,
      publicKey: value.publicKey ?? value.publicKeyPem,
      pairedAt: value.pairedAt,
    };
    const parsed = pairingSchema.safeParse(candidate);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function migrateStorage(storage: StoragePort): Promise<void> {
  const version = await storage.get(STORAGE_KEYS.schemaVersion);
  if (version === STORAGE_VERSION) return;

  const [profileRaw, pairingRaw] = await Promise.all([
    storage.get(STORAGE_KEYS.profile),
    storage.get(STORAGE_KEYS.pairing),
  ]);

  if (profileRaw) {
    try {
      const profile = learnerProfileSchema.parse(JSON.parse(profileRaw));
      await storage.set(STORAGE_KEYS.profile, JSON.stringify(profile));
    } catch {}
  }

  const pairing = parseStoredPairing(pairingRaw);
  if (pairing) await storage.set(STORAGE_KEYS.pairing, JSON.stringify(pairing));

  await storage.set(STORAGE_KEYS.schemaVersion, STORAGE_VERSION);
}
