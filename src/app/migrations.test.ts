import { describe, expect, it } from "vitest";
import type { StoragePort } from "../platform/types";
import { migrateStorage } from "./migrations";
import { RETIRED_STORAGE_KEYS, STORAGE_KEYS, STORAGE_VERSION } from "./storageKeys";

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
  preferredFormats: ["project", "exam"],
  createdAt: "2026-12-01T00:00:00.000Z",
};

const quickTask = {
  id: "task-quick",
  date: "2026-12-11",
  difficulty: "easy",
  title: "Read flexbox",
  objectives: ["Explain flex"],
  steps: ["Read", "Practise"],
  resources: [],
  estMinutes: 30,
  kind: "quick",
  spec: { summary: "Quick", checklist: ["Do it"] },
};

const examTask = {
  id: "task-exam",
  date: "2026-12-12",
  difficulty: "medium",
  title: "Check the basics",
  objectives: ["Recall"],
  steps: ["Answer"],
  resources: [],
  estMinutes: 30,
  kind: "exam",
  spec: {
    topic: "Basics",
    passScore: 70,
    questions: [{ id: "q1", kind: "short", prompt: "Explain", answerKey: "Because" }],
  },
};

const legacyPlan = {
  id: "plan-1",
  version: 1,
  title: "CSS plan",
  createdAt: "2026-12-01T00:00:00.000Z",
  startDate: "2026-12-11",
  days: [
    { date: "2026-12-11", index: 0, tasks: [quickTask] },
    { date: "2026-12-12", index: 1, tasks: [examTask] },
  ],
  profileId: "p1",
  generatedBy: "manual",
  sourceProfileUpdatedAt: "2026-12-01T00:00:00.000Z",
};

describe("storage migration v4", () => {
  it("normalizes a legacy profile and converts daily minutes into a range", async () => {
    const storage = memoryStorage({
      [STORAGE_KEYS.schemaVersion]: "3",
      [STORAGE_KEYS.profile]: JSON.stringify(legacyProfile),
    });
    await migrateStorage(storage);
    const profile = JSON.parse(storage.values.get(STORAGE_KEYS.profile) ?? "{}");
    expect(profile.goals).toBeUndefined();
    expect(profile.dailyMinutes).toBeUndefined();
    expect(profile.lessonMinutesMin).toBe(45);
    expect(profile.lessonMinutesMax).toBe(45);
    expect(profile.surveyResponses).toEqual([]);
    expect(storage.values.get(STORAGE_KEYS.schemaVersion)).toBe(STORAGE_VERSION);
  });

  it("does not advance the version when the profile cannot be parsed", async () => {
    const storage = memoryStorage({
      [STORAGE_KEYS.schemaVersion]: "3",
      [STORAGE_KEYS.profile]: "not json",
    });
    await migrateStorage(storage);
    expect(storage.values.get(STORAGE_KEYS.schemaVersion)).toBe("3");
    expect(storage.values.get(STORAGE_KEYS.profile)).toBe("not json");
  });

  it("normalizes progress and drops streak fields", async () => {
    const storage = memoryStorage({
      [STORAGE_KEYS.schemaVersion]: "3",
      [STORAGE_KEYS.progress]: JSON.stringify({
        xp: 320,
        level: 1,
        streakDays: 4,
        lastCompletedDate: "2026-12-10",
        badges: ["first-pass"],
        history: [
          { taskId: "t1", date: "2026-12-09", xpEarned: 150, kind: "project" },
          { taskId: "t2", date: "2026-12-10", xpEarned: 170, kind: "quick" },
        ],
      }),
    });
    await migrateStorage(storage);
    const progress = JSON.parse(storage.values.get(STORAGE_KEYS.progress) ?? "{}");
    expect(progress).toEqual({ xp: 320, level: 1, completedTaskIds: ["t1", "t2"] });
  });

  it("converts a dated plan into ordered lessons and keeps task ids and exams", async () => {
    const storage = memoryStorage({
      [STORAGE_KEYS.schemaVersion]: "3",
      [STORAGE_KEYS.profile]: JSON.stringify(legacyProfile),
      [STORAGE_KEYS.plan]: JSON.stringify(legacyPlan),
      [STORAGE_KEYS.progress]: JSON.stringify({
        xp: 50,
        level: 1,
        streakDays: 2,
        lastCompletedDate: "2026-12-11",
        completedTaskIds: ["task-quick"],
      }),
      [RETIRED_STORAGE_KEYS.config]: JSON.stringify({ enabled: true }),
      [RETIRED_STORAGE_KEYS.todayChoices]: JSON.stringify({ "2026-12-11": "task-quick" }),
    });
    await migrateStorage(storage);
    const plan = JSON.parse(storage.values.get(STORAGE_KEYS.plan) ?? "{}");
    expect(plan.version).toBe(2);
    expect(plan.startDate).toBeUndefined();
    expect(plan.lessons).toHaveLength(2);
    expect(plan.lessons[0]).toMatchObject({
      index: 0,
      skill: "CSS",
      topic: "Read flexbox",
      kind: "lesson",
    });
    expect(plan.lessons[0].tasks[0].id).toBe("task-quick");
    expect(plan.lessons[0].tasks[0].date).toBeUndefined();
    expect(plan.lessons[1].tasks[0].kind).toBe("exam");
    expect(plan.lessons[1].tasks[0].id).toBe("task-exam");
    expect(plan.lessons.every((lesson: { kind: string }) => lesson.kind === "lesson")).toBe(true);

    expect(storage.values.get(STORAGE_KEYS.lessonChoices)).toBe("{}");
    expect(storage.values.get(STORAGE_KEYS.skillLibrary)).toBe("[]");
    expect(storage.values.get(STORAGE_KEYS.planDraft)).toBe("null");
    expect(storage.values.has(RETIRED_STORAGE_KEYS.config)).toBe(false);
    expect(storage.values.has(RETIRED_STORAGE_KEYS.todayChoices)).toBe(false);
    expect(storage.values.get(STORAGE_KEYS.schemaVersion)).toBe(STORAGE_VERSION);
  });

  it("treats stored null profile and plan as empty and still advances", async () => {
    const storage = memoryStorage({
      [STORAGE_KEYS.schemaVersion]: "3",
      [STORAGE_KEYS.profile]: "null",
      [STORAGE_KEYS.plan]: "null",
    });
    await migrateStorage(storage);
    expect(storage.values.get(STORAGE_KEYS.schemaVersion)).toBe(STORAGE_VERSION);
    expect(storage.values.get(STORAGE_KEYS.lessonChoices)).toBe("{}");
    expect(storage.values.get(STORAGE_KEYS.skillLibrary)).toBe("[]");
  });

  it("does not advance or overwrite anything when plan conversion fails", async () => {
    const storage = memoryStorage({
      [STORAGE_KEYS.schemaVersion]: "3",
      [STORAGE_KEYS.profile]: JSON.stringify(legacyProfile),
      [STORAGE_KEYS.plan]: "not json",
    });
    await migrateStorage(storage);
    expect(storage.values.get(STORAGE_KEYS.schemaVersion)).toBe("3");
    expect(storage.values.get(STORAGE_KEYS.plan)).toBe("not json");
    expect(JSON.parse(storage.values.get(STORAGE_KEYS.profile) ?? "{}").dailyMinutes).toBe(45);
  });

  it("does nothing on an already current store", async () => {
    const storage = memoryStorage({
      [STORAGE_KEYS.schemaVersion]: STORAGE_VERSION,
      [STORAGE_KEYS.profile]: "legacy not json",
      [RETIRED_STORAGE_KEYS.config]: "{}",
    });
    await migrateStorage(storage);
    expect(storage.values.get(STORAGE_KEYS.profile)).toBe("legacy not json");
    expect(storage.values.get(RETIRED_STORAGE_KEYS.config)).toBe("{}");
  });
});
