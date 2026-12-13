import type { StoragePort } from "../platform/types";
import {
  learnerProfileSchema,
  legacyLearningPlanSchema,
  plannedTaskSchema,
  progressSchema,
} from "../domain/schemas";
import type { LearnerProfile, LearningPlan, PlannedTask } from "../domain/schemas";
import { assembleLearningPlan, parseLearningPlan } from "../domain/plan";
import { RETIRED_STORAGE_KEYS, STORAGE_KEYS, STORAGE_VERSION } from "./storageKeys";

function clampMinutes(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(720, Math.max(5, Math.round(value)));
}

function migrateProfile(
  raw: string | null,
): { ok: true; value: LearnerProfile | null } | { ok: false } {
  if (!raw) return { ok: true, value: null };
  try {
    const value = JSON.parse(raw) as Record<string, unknown> | null;
    if (value === null) return { ok: true, value: null };
    if (typeof value !== "object" || Array.isArray(value)) return { ok: false };
    const legacyMinutes =
      typeof value.dailyMinutes === "number" ? value.dailyMinutes : null;
    const min = clampMinutes(
      typeof value.lessonMinutesMin === "number"
        ? value.lessonMinutesMin
        : (legacyMinutes ?? 60),
      60,
    );
    const max = clampMinutes(
      typeof value.lessonMinutesMax === "number"
        ? value.lessonMinutesMax
        : (legacyMinutes ?? 120),
      120,
    );
    const profile = learnerProfileSchema.parse({
      ...value,
      lessonMinutesMin: Math.min(min, max),
      lessonMinutesMax: Math.max(min, max),
    });
    return { ok: true, value: profile };
  } catch {
    return { ok: false };
  }
}

function migrateProgress(raw: string | null): { ok: true; value: string | null } | { ok: false } {
  if (!raw) return { ok: true, value: null };
  try {
    const value = JSON.parse(raw) as Record<string, unknown> | null;
    if (value === null) return { ok: true, value: null };
    if (typeof value !== "object" || Array.isArray(value)) return { ok: false };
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
    const parsed = progressSchema.parse({
      xp: typeof value.xp === "number" ? value.xp : 0,
      level: typeof value.level === "number" ? value.level : 1,
      completedTaskIds,
    });
    return { ok: true, value: JSON.stringify(parsed) };
  } catch {
    return { ok: false };
  }
}

function migratePlan(
  raw: string | null,
  profile: LearnerProfile | null,
): { ok: true; value: string | null } | { ok: false } {
  if (!raw) return { ok: true, value: null };
  try {
    const value = JSON.parse(raw) as Record<string, unknown> | null;
    if (value === null) return { ok: true, value: null };
    if (typeof value !== "object" || Array.isArray(value)) return { ok: false };
    if (value.version === 2 || Array.isArray(value.lessons)) {
      return { ok: true, value: JSON.stringify(parseLearningPlan(value)) };
    }
    const legacy = legacyLearningPlanSchema.parse(value);
    const skill = profile?.targetSkills[0] ?? legacy.title;
    const lessons = legacy.days.map((day, index) => {
      const tasks = day.tasks.map(
        (task): PlannedTask => plannedTaskSchema.parse(task),
      );
      return {
        skill,
        topic: tasks[0]?.title ?? `Lesson ${index + 1}`,
        kind: "lesson" as const,
        tasks,
      };
    });
    const plan: LearningPlan = assembleLearningPlan({
      title: legacy.title,
      profileId: legacy.profileId,
      sourceProfileUpdatedAt: legacy.sourceProfileUpdatedAt,
      generatedBy: legacy.generatedBy,
      lessons,
    });
    return { ok: true, value: JSON.stringify(plan) };
  } catch {
    return { ok: false };
  }
}

async function addIfAbsent(storage: StoragePort, key: string, value: string): Promise<void> {
  const current = await storage.get(key);
  if (current === null) await storage.set(key, value);
}

export async function migrateStorage(storage: StoragePort): Promise<void> {
  const version = await storage.get(STORAGE_KEYS.schemaVersion);
  if (version === STORAGE_VERSION) return;

  const [profileRaw, progressRaw, planRaw] = await Promise.all([
    storage.get(STORAGE_KEYS.profile),
    storage.get(STORAGE_KEYS.progress),
    storage.get(STORAGE_KEYS.plan),
  ]);

  const profile = migrateProfile(profileRaw);
  if (!profile.ok) return;

  const progress = migrateProgress(progressRaw);
  if (!progress.ok) return;

  const plan = migratePlan(planRaw, profile.value);
  if (!plan.ok) return;

  if (profile.value) {
    await storage.set(STORAGE_KEYS.profile, JSON.stringify(profile.value));
  }
  if (progress.value) await storage.set(STORAGE_KEYS.progress, progress.value);
  if (plan.value) await storage.set(STORAGE_KEYS.plan, plan.value);

  await addIfAbsent(storage, STORAGE_KEYS.lessonChoices, "{}");
  await addIfAbsent(storage, STORAGE_KEYS.skillLibrary, "[]");
  await addIfAbsent(storage, STORAGE_KEYS.planDraft, "null");

  await storage.remove(RETIRED_STORAGE_KEYS.config);
  await storage.remove(RETIRED_STORAGE_KEYS.todayChoices);
  await storage.set(STORAGE_KEYS.schemaVersion, STORAGE_VERSION);
}
