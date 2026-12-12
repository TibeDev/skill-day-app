import type { StoragePort } from "../platform/types";
import { learnerProfileSchema, progressSchema } from "../domain/schemas";
import { STORAGE_KEYS, STORAGE_VERSION } from "./storageKeys";

function migrateProgress(raw: string | null): { ok: boolean; value: string | null } {
  if (!raw) return { ok: true, value: null };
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
    return parsed.success
      ? { ok: true, value: JSON.stringify(parsed.data) }
      : { ok: false, value: null };
  } catch {
    return { ok: false, value: null };
  }
}

export async function migrateStorage(storage: StoragePort): Promise<void> {
  const version = await storage.get(STORAGE_KEYS.schemaVersion);
  if (version === STORAGE_VERSION) return;

  const [profileRaw, progressRaw] = await Promise.all([
    storage.get(STORAGE_KEYS.profile),
    storage.get(STORAGE_KEYS.progress),
  ]);

  let profile: string | null = null;
  if (profileRaw) {
    try {
      profile = JSON.stringify(learnerProfileSchema.parse(JSON.parse(profileRaw)));
    } catch {
      return;
    }
  }

  const progress = migrateProgress(progressRaw);
  if (!progress.ok) return;

  if (profile) await storage.set(STORAGE_KEYS.profile, profile);
  if (progress.value) await storage.set(STORAGE_KEYS.progress, progress.value);
  await storage.set(STORAGE_KEYS.schemaVersion, STORAGE_VERSION);
}
