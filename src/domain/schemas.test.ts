import { describe, expect, it } from "vitest";
import {
  difficultySchema,
  learnerProfileSchema,
  legacyLearningPlanSchema,
  plannedTaskInputSchema,
  plannedTaskSchema,
  progressSchema,
  savedSkillSchema,
} from "./schemas";

const quickTask = {
  id: "task-1",
  difficulty: "easy",
  title: "Learn compound interest",
  objectives: ["Explain compounding"],
  steps: ["Read a primer", "Work an example"],
  resources: [],
  estMinutes: 45,
  kind: "quick",
  spec: { summary: "Quick lesson", checklist: ["Explain it back"] },
};

const examTask = {
  ...quickTask,
  kind: "exam",
  spec: {
    topic: "Basics",
    passScore: 70,
    questions: [{ id: "q1", kind: "short", prompt: "Explain it", answerKey: "Because" }],
  },
};

describe("schemas", () => {
  it("accepts a planned task without a date", () => {
    expect(plannedTaskSchema.parse(quickTask).title).toBe("Learn compound interest");
  });

  it("strips a legacy date from a stored task", () => {
    const parsed = plannedTaskSchema.parse({ ...quickTask, date: "2026-12-11" });
    expect("date" in parsed).toBe(false);
  });

  it("never accepts an exam as new plan input", () => {
    expect(plannedTaskInputSchema.safeParse(quickTask).success).toBe(true);
    expect(plannedTaskInputSchema.safeParse(examTask).success).toBe(false);
  });

  it("still parses a legacy exam task", () => {
    expect(plannedTaskSchema.parse(examTask).kind).toBe("exam");
  });

  it("rejects an unknown difficulty", () => {
    expect(difficultySchema.safeParse("extreme").success).toBe(false);
  });

  it("rejects a task whose spec does not match its kind", () => {
    expect(
      plannedTaskSchema.safeParse({
        ...quickTask,
        spec: { brief: "Build it", deliverables: ["A"], requirements: ["B"], rubric: ["C"] },
      }).success,
    ).toBe(false);
  });

  it("parses a legacy plan with days, dates, and exams", () => {
    const legacy = {
      id: "plan-1",
      version: 1,
      title: "Legacy",
      createdAt: "2026-12-01T00:00:00.000Z",
      startDate: "2026-12-11",
      days: [
        {
          date: "2026-12-11",
          index: 0,
          tasks: [{ ...examTask, date: "2026-12-11" }],
        },
      ],
      profileId: "p1",
      generatedBy: "manual",
      sourceProfileUpdatedAt: "2026-12-01T00:00:00.000Z",
    };
    const parsed = legacyLearningPlanSchema.parse(legacy);
    expect(parsed.days[0].tasks[0].kind).toBe("exam");
  });

  it("defaults a profile to a 60-120 lesson range", () => {
    const result = learnerProfileSchema.parse({
      id: "p1",
      createdAt: "2026-12-01T00:00:00.000Z",
    });
    expect(result.lessonMinutesMin).toBe(60);
    expect(result.lessonMinutesMax).toBe(120);
    expect(result.anythingElse).toBe("");
  });

  it("strips retired progress fields", () => {
    const parsed = progressSchema.parse({
      xp: 50,
      level: 1,
      streakDays: 4,
      lastCompletedDate: "2026-12-10",
      completedTaskIds: ["t1"],
    });
    expect(parsed).toEqual({ xp: 50, level: 1, completedTaskIds: ["t1"] });
  });

  it("defaults saved skill snapshot fields", () => {
    const parsed = savedSkillSchema.parse({
      id: "s1",
      name: "Spanish",
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    });
    expect(parsed.level).toBe("");
    expect(parsed.lessonMinutesMin).toBe(60);
    expect(parsed.lessonMinutesMax).toBe(120);
  });
});
