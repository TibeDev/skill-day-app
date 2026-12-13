import { describe, expect, it } from "vitest";
import type { Lesson } from "./schemas";
import {
  appendLessonChunk,
  applyOutlineToDraft,
  chunkCount,
  chunkEntries,
  createPlanDraft,
  isDraftComplete,
  lessonPlanFromOutline,
  planFromDraft,
} from "./draft";

const outline = {
  title: "Web plan",
  skills: [
    { name: "HTML", lessons: 4, goals: ["Structure"], projectArc: "A page" },
    { name: "CSS", lessons: 3, goals: ["Layout"], projectArc: "A layout" },
  ],
  totalLessons: 7,
  warnings: [],
};

function task(id: string, kind: "quick" | "project") {
  const base = {
    id,
    difficulty: "easy" as const,
    title: id,
    objectives: ["One"],
    steps: ["Do"],
    resources: [],
    estMinutes: 60,
  };
  return kind === "quick"
    ? { ...base, kind, spec: { summary: "Short", checklist: ["Done"] } }
    : {
        ...base,
        kind,
        spec: {
          brief: "Build",
          deliverables: ["File"],
          requirements: ["Works"],
          rubric: ["Works"],
        },
      };
}

function lesson(index: number, skill: string, kind: "lesson" | "milestone"): Lesson {
  return {
    id: `lesson-${index}`,
    index,
    skill,
    topic: `Topic ${index + 1}`,
    kind,
    tasks: [task(`task-${index}`, kind === "milestone" ? "project" : "quick")],
  };
}

function draftFor(order: "focus" | "mix") {
  return createPlanDraft({
    profileId: "p1",
    sourceProfileUpdatedAt: "2026-12-01T00:00:00.000Z",
    requestedLessons: 7,
    optionsPerLesson: 1,
    lessonMinutesMin: 60,
    lessonMinutesMax: 120,
    skillOrder: order,
    outline,
  });
}

describe("lesson plan ordering", () => {
  it("groups skills in Focus order and places a milestone at lesson 7", () => {
    const plan = lessonPlanFromOutline(outline, "focus");
    expect(plan.map((entry) => entry.skill)).toEqual([
      "HTML",
      "HTML",
      "HTML",
      "HTML",
      "CSS",
      "CSS",
      "CSS",
    ]);
    expect(plan[6].kind).toBe("milestone");
    expect(plan.slice(0, 6).every((entry) => entry.kind === "lesson")).toBe(true);
  });

  it("rotates skills in Mix order with no repeats on consecutive lessons", () => {
    const plan = lessonPlanFromOutline(outline, "mix");
    expect(plan).toHaveLength(7);
    expect(plan.filter((entry) => entry.skill === "HTML")).toHaveLength(4);
    expect(plan.filter((entry) => entry.skill === "CSS")).toHaveLength(3);
    for (let index = 1; index < plan.length; index += 1) {
      expect(plan[index].skill).not.toBe(plan[index - 1].skill);
    }
    expect(plan[6].kind).toBe("milestone");
  });

  it("splits lesson plans into chunks of at most seven", () => {
    const plan = lessonPlanFromOutline(
      {
        title: "Long",
        skills: [
          { name: "HTML", lessons: 10, goals: [], projectArc: "" },
          { name: "CSS", lessons: 9, goals: [], projectArc: "" },
        ],
        totalLessons: 19,
        warnings: [],
      },
      "focus",
    );
    const draft = createPlanDraft({
      profileId: "p1",
      sourceProfileUpdatedAt: "2026-12-01T00:00:00.000Z",
      requestedLessons: 19,
      optionsPerLesson: 1,
      lessonMinutesMin: 60,
      lessonMinutesMax: 120,
      skillOrder: "focus",
      outline: {
        title: "Long",
        skills: [
          { name: "HTML", lessons: 10, goals: [], projectArc: "" },
          { name: "CSS", lessons: 9, goals: [], projectArc: "" },
        ],
        totalLessons: 19,
        warnings: [],
      },
    });
    expect(chunkCount(draft)).toBe(3);
    expect(chunkEntries(plan, 0)).toHaveLength(7);
    expect(chunkEntries(plan, 2)).toHaveLength(5);
    expect(chunkEntries(plan, 2)[0].index).toBe(14);
    expect(plan[13].kind).toBe("milestone");
  });
});

describe("plan draft resume", () => {
  it("appends chunks and reports completion", () => {
    const draft = draftFor("focus");
    expect(draft.nextChunk).toBe(0);
    expect(isDraftComplete(draft)).toBe(false);

    const first = draft.lessonPlan
      .slice(0, 7)
      .map((entry) => lesson(entry.index, entry.skill, entry.kind));
    const next = appendLessonChunk(draft, first);
    expect(next.nextChunk).toBe(1);
    expect(next.chunks).toHaveLength(1);
    expect(isDraftComplete(next)).toBe(true);

    const plan = planFromDraft(next);
    expect(plan.lessons).toHaveLength(7);
    expect(plan.lessons[6].kind).toBe("milestone");
    expect(plan.lessons[6].tasks[0].kind).toBe("project");
  });

  it("keeps saved chunks when a later outline is applied only after reset", () => {
    const draft = draftFor("focus");
    const first = draft.lessonPlan
      .slice(0, 7)
      .map((entry) => lesson(entry.index, entry.skill, entry.kind));
    const withChunk = appendLessonChunk(draft, first);
    expect(withChunk.chunks).toHaveLength(1);
    const reset = applyOutlineToDraft(withChunk, { ...outline, title: "Updated" });
    expect(reset.chunks).toEqual([]);
    expect(reset.nextChunk).toBe(0);
    expect(reset.title).toBe("Updated");
  });
});
