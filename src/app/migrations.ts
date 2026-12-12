import type { StoragePort } from "../platform/types";
import { learnerProfileSchema, pairingSchema, progressSchema } from "../domain/schemas";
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

function migrateProgress(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    let completedTaskIds: string[] = [];
    if (Array.isArray(value.completedTaskIds)) {
      completedTaskIds = value.completedTaskIds.filter(
        (id): id is string => typeof id === "string",
      );
    } else if (Array.isArray(value.history)) {
      completedTaskIds = value.history
        .map((entry) =>
          entry && typeof entry === "object"
            ? (entry as Record<string, unknown>).taskId
            : null,
        )
        .filter((id): id is string => typeof id === "string");
    }
    const parsed = progressSchema.safeParse({
      xp: typeof value.xp === "number" ? value.xp : 0,
      level: typeof value.level === "number" ? value.level : 1,
      streakDays: typeof value.streakDays === "number" ? value.streakDays : 0,
      lastCompletedDate:
        typeof value.lastCompletedDate === "string" ? value.lastCompletedDate : null,
      completedTaskIds,
    });
    return parsed.success ? JSON.stringify(parsed.data) : null;
  } catch {
    return null;
  }
}

export async function migrateStorage(storage: StoragePort): Promise<void> {
  const version = await storage.get(STORAGE_KEYS.schemaVersion);
  if (version === STORAGE_VERSION) return;

  const [profileRaw, pairingRaw, progressRaw] = await Promise.all([
    storage.get(STORAGE_KEYS.profile),
    storage.get(STORAGE_KEYS.pairing),
    storage.get(STORAGE_KEYS.progress),
  ]);

  if (profileRaw) {
    try {
      const profile = learnerProfileSchema.parse(JSON.parse(profileRaw));
      await storage.set(STORAGE_KEYS.profile, JSON.stringify(profile));
    } catch {}
  }

  const pairing = parseStoredPairing(pairingRaw);
  if (pairing) await storage.set(STORAGE_KEYS.pairing, JSON.stringify(pairing));

  const progress = migrateProgress(progressRaw);
  if (progress) await storage.set(STORAGE_KEYS.progress, progress);

  await storage.set(STORAGE_KEYS.schemaVersion, STORAGE_VERSION);
}
