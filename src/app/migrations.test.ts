import { describe, expect, it } from "vitest";
import type { StoragePort } from "../platform/types";
import { migrateStorage } from "./migrations";
import { STORAGE_KEYS, STORAGE_VERSION } from "./storageKeys";

function memoryStorage(initial: Record<string, string> = {}): StoragePort & { values: Map<string, string> } {
  const values = new Map(Object.entries(initial));
  return {
    values,
    async get(key) {
      return values.get(key) ?? null;
    },
    async set(key, value) {
      values.set(key, value);
    },
    async remove(key) {
      values.delete(key);
    },
  };
}

const legacyProfile = {
  id: "p1",
  goals: ["Learn CSS"],
  interests: ["Design"],
  currentLevel: "beginner",
  dailyMinutes: 45,
  targetSkills: ["CSS"],
  createdAt: "2026-12-01T00:00:00.000Z",
};

describe("storage migration", () => {
  it("normalizes a legacy profile and keeps its fields", async () => {
    const storage = memoryStorage({ [STORAGE_KEYS.profile]: JSON.stringify(legacyProfile) });
    await migrateStorage(storage);
    const profile = JSON.parse(storage.values.get(STORAGE_KEYS.profile) ?? "{}");
    expect(profile.goals).toEqual(["Learn CSS"]);
    expect(profile.displayName).toBe("");
    expect(profile.surveyResponses).toEqual([]);
    expect(profile.onboardingCompletedAt).toBeUndefined();
    expect(storage.values.get(STORAGE_KEYS.schemaVersion)).toBe(STORAGE_VERSION);
  });

  it("renames pairing publicKeyPem without touching progress", async () => {
    const storage = memoryStorage({
      [STORAGE_KEYS.pairing]: JSON.stringify({
        deviceId: "desktop-1",
        publicKeyPem: "old-key",
        pairedAt: "2026-12-01T00:00:00.000Z",
      }),
      [STORAGE_KEYS.progress]: JSON.stringify({ xp: 50 }),
    });
    await migrateStorage(storage);
    const pairing = JSON.parse(storage.values.get(STORAGE_KEYS.pairing) ?? "{}");
    expect(pairing.publicKey).toBe("old-key");
    expect(pairing.publicKeyPem).toBeUndefined();
    expect(storage.values.get(STORAGE_KEYS.progress)).toBe(JSON.stringify({ xp: 50 }));
  });

  it("does nothing on an already current store", async () => {
    const storage = memoryStorage({
      [STORAGE_KEYS.schemaVersion]: STORAGE_VERSION,
      [STORAGE_KEYS.profile]: "legacy not json",
    });
    await migrateStorage(storage);
    expect(storage.values.get(STORAGE_KEYS.profile)).toBe("legacy not json");
  });
});
