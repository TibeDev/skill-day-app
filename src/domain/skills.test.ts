import { describe, expect, it } from "vitest";
import type { PlannedTask } from "./schemas";
import { assembleLearningPlan } from "./plan";
import { removeSavedSkill, updateSavedSkill, upsertSavedSkill, upsertSavedSkills } from "./skills";

function task(id: string): PlannedTask {
  return {
    id,
    difficulty: "easy",
    title: id,
    objectives: ["One"],
    steps: ["Do"],
    resources: [],
    estMinutes: 60,
    kind: "quick",
    spec: { summary: "Short", checklist: ["Done"] },
  };
}

const input = {
  name: "Spanish",
  level: "Beginner",
  focus: "Ordering food",
  preferredFormats: ["video" as const],
  lessonMinutesMin: 60,
  lessonMinutesMax: 120,
};

describe("saved skills", () => {
  it("upserts a snapshot by name and preserves its identity", () => {
    const library = upsertSavedSkill([], input);
    expect(library).toHaveLength(1);
    expect(library[0].name).toBe("Spanish");
    expect(library[0].focus).toBe("Ordering food");

    const updated = upsertSavedSkill(library, {
      ...input,
      name: "spanish",
      level: "Confident",
      focus: "Travel",
    });
    expect(updated).toHaveLength(1);
    expect(updated[0].id).toBe(library[0].id);
    expect(updated[0].createdAt).toBe(library[0].createdAt);
    expect(updated[0].level).toBe("Confident");
    expect(updated[0].focus).toBe("Travel");
  });

  it("adds several skills from onboarding", () => {
    const library = upsertSavedSkills([], [
      input,
      { ...input, name: "HTML", focus: "Structure" },
    ]);
    expect(library.map((skill) => skill.name)).toEqual(["Spanish", "HTML"]);
  });

  it("edits and deletes without changing an existing plan", () => {
    const library = upsertSavedSkill([], input);
    const plan = assembleLearningPlan({
      title: "Existing plan",
      profileId: "p1",
      sourceProfileUpdatedAt: "2026-12-01T00:00:00.000Z",
      generatedBy: "manual",
      lessons: [{ skill: "Spanish", topic: "Food", tasks: [task("t1")] }],
    });
    const before = JSON.stringify(plan);

    const edited = updateSavedSkill(library, library[0].id, { focus: "Travel" });
    expect(edited[0].focus).toBe("Travel");
    expect(JSON.stringify(plan)).toBe(before);

    expect(removeSavedSkill(edited, library[0].id)).toEqual([]);
  });
});
