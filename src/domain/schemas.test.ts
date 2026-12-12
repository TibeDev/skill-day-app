import { describe, expect, it } from "vitest";
import { blockConfigSchema, dailyTaskSchema, difficultySchema, learnerProfileSchema } from "./schemas";

const task = {
  id: "task-1",
  date: "2026-12-11",
  difficulty: "easy",
  title: "Learn compound interest",
  objectives: ["Explain compounding"],
  steps: ["Read a primer", "Work an example"],
  resources: [],
  estMinutes: 45,
  deadlineISO: "2026-12-11T19:00:00.000Z",
  kind: "quick",
  spec: { summary: "Quick lesson", checklist: ["Explain it back"] },
  status: "todo",
};

const projectSpec = {
  brief: "Build it",
  deliverables: ["A file"],
  requirements: ["It works"],
  rubric: ["Works"],
};

const examSpec = {
  topic: "Basics",
  passScore: 70,
  questions: [{ id: "q1", kind: "short", prompt: "Explain it", answerKey: "Because" }],
};

describe("schemas", () => {
  it("accepts a valid daily task", () => {
    expect(dailyTaskSchema.parse(task).title).toBe("Learn compound interest");
  });

  it("rejects an unknown difficulty", () => {
    expect(difficultySchema.safeParse("extreme").success).toBe(false);
  });

  it("rejects a task whose spec does not match its kind", () => {
    expect(
      dailyTaskSchema.safeParse({ ...task, kind: "quick", spec: projectSpec }).success,
    ).toBe(false);
    expect(
      dailyTaskSchema.safeParse({ ...task, kind: "project", spec: examSpec }).success,
    ).toBe(false);
  });

  it("rejects a malformed deadline time", () => {
    const result = blockConfigSchema.safeParse({
      enabled: true,
      deadlineTime: "7pm",
      blockedPackages: ["com.instagram.android"],
    });
    expect(result.success).toBe(false);
  });

  it("defaults an old config to a 120 minute screen-time limit", () => {
    const result = blockConfigSchema.parse({
      enabled: true,
      deadlineTime: "19:00",
      blockedPackages: ["com.instagram.android"],
    });
    expect(result.screenTimeLimitMinutes).toBe(120);
  });

  it("defaults a legacy profile to the new survey fields", () => {
    const result = learnerProfileSchema.parse({
      id: "p1",
      createdAt: "2026-12-01T00:00:00.000Z",
    });
    expect(result.skillLevels).toEqual([]);
    expect(result.anythingElse).toBe("");
    expect(
      learnerProfileSchema.parse({
        id: "p2",
        createdAt: "2026-12-01T00:00:00.000Z",
        skillLevels: [{ name: "Spanish", level: "Beginner" }],
      }).skillLevels[0].focus,
    ).toBe("");
  });
});
