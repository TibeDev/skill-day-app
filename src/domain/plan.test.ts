import { describe, expect, it } from "vitest";
import type { Lesson, LearningPlan, PlannedTask, Progress } from "./schemas";
import {
  assembleLearningPlan,
  chosenTaskForLesson,
  completeTaskDirect,
  currentLesson,
  currentLessonIndex,
  isPlanComplete,
  lessonStatus,
  lessonsDone,
  milestoneForIndex,
  parseLearningPlan,
  planSkills,
  validateLearningPlan,
} from "./plan";
import { emptyProgress } from "./xp";

function task(
  id: string,
  kind: PlannedTask["kind"] = "quick",
  estMinutes = 45,
): PlannedTask {
  const base = {
    id,
    difficulty: "easy" as const,
    title: `Task ${id}`,
    objectives: ["Learn one thing"],
    steps: ["Read", "Practice"],
    resources: [],
    estMinutes,
  };
  if (kind === "quick") {
    return { ...base, kind, spec: { summary: "Short", checklist: ["Do it"] } };
  }
  if (kind === "project") {
    return {
      ...base,
      kind,
      spec: {
        brief: "Build it",
        deliverables: ["A file"],
        requirements: ["It works"],
        rubric: ["Works"],
      },
    };
  }
  return {
    ...base,
    kind,
    spec: {
      topic: "Basics",
      passScore: 70,
      questions: [{ id: "q1", kind: "short", prompt: "Explain it", answerKey: "Because" }],
    },
  };
}

function lesson(
  index: number,
  tasks: PlannedTask[] = [task(`task-${index}`)],
  kind: Lesson["kind"] = "lesson",
): { skill: string; topic: string; kind: Lesson["kind"]; tasks: PlannedTask[] } {
  return { skill: "HTML", topic: `Topic ${index + 1}`, kind, tasks };
}

function planFor(count = 3): LearningPlan {
  return assembleLearningPlan({
    title: "Test plan",
    profileId: "profile-1",
    sourceProfileUpdatedAt: "2026-12-01T00:00:00.000Z",
    generatedBy: "manual",
    lessons: Array.from({ length: count }, (_, index) => lesson(index)),
  });
}

describe("lessons", () => {
  it("marks every seventh 1-based lesson as a milestone", () => {
    expect(milestoneForIndex(0)).toBe(false);
    expect(milestoneForIndex(5)).toBe(false);
    expect(milestoneForIndex(6)).toBe(true);
    expect(milestoneForIndex(7)).toBe(false);
    expect(milestoneForIndex(13)).toBe(true);
  });

  it("accepts a valid plan", () => {
    const plan = planFor(3);
    expect(validateLearningPlan(plan)).toEqual([]);
    expect(parseLearningPlan(plan).lessons).toHaveLength(3);
    expect(plan.lessons.map((item) => item.index)).toEqual([0, 1, 2]);
  });

  it("does not require imported plans to have milestones", () => {
    const plan = planFor(7);
    expect(plan.lessons.every((item) => item.kind === "lesson")).toBe(true);
    expect(validateLearningPlan(plan)).toEqual([]);
  });

  it("rejects duplicate task ids", () => {
    const plan = planFor(2);
    const broken = {
      ...plan,
      lessons: [
        plan.lessons[0],
        {
          ...plan.lessons[1],
          tasks: [{ ...plan.lessons[1].tasks[0], id: plan.lessons[0].tasks[0].id }],
        },
      ],
    };
    expect(validateLearningPlan(broken).join(" ")).toMatch(/Duplicate/i);
  });

  it("rejects a milestone with more than one task or a non-project task", () => {
    const plan = planFor(7);
    const twoTasks = {
      ...plan,
      lessons: plan.lessons.map((item, index) =>
        index === 6
          ? {
              ...item,
              kind: "milestone" as const,
              tasks: [task("m1", "project"), task("m2", "quick")],
            }
          : item,
      ),
    };
    expect(validateLearningPlan(twoTasks).join(" ")).toMatch(/one project/i);

    const quickMilestone = {
      ...plan,
      lessons: plan.lessons.map((item, index) =>
        index === 6 ? { ...item, kind: "milestone" as const, tasks: [task("m1")] } : item,
      ),
    };
    expect(validateLearningPlan(quickMilestone).join(" ")).toMatch(/one project/i);
  });

  it("rejects a lesson with no tasks", () => {
    const plan = planFor(1);
    const broken = { ...plan, lessons: [{ ...plan.lessons[0], tasks: [] }] };
    expect(validateLearningPlan(broken).join(" ")).toMatch(/1 to 5/i);
  });

  it("rejects a plan that exceeds 31 lessons", () => {
    expect(() =>
      assembleLearningPlan({
        title: "Too long",
        profileId: "profile-1",
        sourceProfileUpdatedAt: "2026-12-01T00:00:00.000Z",
        generatedBy: "manual",
        lessons: Array.from({ length: 32 }, (_, index) => lesson(index)),
      }),
    ).toThrow(/1 to 31 lessons/i);
  });

  it("checks the expected lesson count", () => {
    expect(() =>
      assembleLearningPlan({
        title: "Wrong count",
        profileId: "profile-1",
        sourceProfileUpdatedAt: "2026-12-01T00:00:00.000Z",
        generatedBy: "manual",
        lessons: Array.from({ length: 2 }, (_, index) => lesson(index)),
        expectedLessons: 3,
      }),
    ).toThrow(/exactly 3 lessons/i);
  });
});

describe("sequential progress", () => {
  it("finds the first incomplete lesson", () => {
    const plan = planFor(3);
    const progress: Progress = { ...emptyProgress(), completedTaskIds: ["task-0"] };
    expect(currentLesson(plan, progress)?.index).toBe(1);
    expect(currentLessonIndex(plan, progress)).toBe(1);
    expect(lessonsDone(plan, progress)).toBe(1);
  });

  it("requires a choice when a lesson has several options", () => {
    const plan = planFor(1);
    const multi = assembleLearningPlan({
      title: "Choice plan",
      profileId: "profile-1",
      sourceProfileUpdatedAt: "2026-12-01T00:00:00.000Z",
      generatedBy: "manual",
      lessons: [{ ...lesson(0), tasks: [task("a"), task("b")] }],
    });
    const item = multi.lessons[0];
    expect(plan.lessons[0].tasks).toHaveLength(1);
    expect(chosenTaskForLesson(item)).toBeNull();
    expect(chosenTaskForLesson(item, "b")?.id).toBe("b");
  });

  it("advances immediately after any option is completed", () => {
    const plan = planFor(2);
    const result = completeTaskDirect(emptyProgress(), plan.lessons[0].tasks[0]);
    expect(result.progress.completedTaskIds).toEqual([plan.lessons[0].tasks[0].id]);
    expect(currentLesson(plan, result.progress)?.index).toBe(1);
  });

  it("allows several lessons in one session", () => {
    const plan = planFor(3);
    let progress = emptyProgress();
    progress = completeTaskDirect(progress, plan.lessons[0].tasks[0]).progress;
    progress = completeTaskDirect(progress, plan.lessons[1].tasks[0]).progress;
    expect(currentLesson(plan, progress)?.index).toBe(2);
    expect(lessonsDone(plan, progress)).toBe(2);
    expect(progress.xp).toBe(100);
  });

  it("is idempotent and rejects direct completion twice", () => {
    const plan = planFor(1);
    const done = completeTaskDirect(emptyProgress(), plan.lessons[0].tasks[0]).progress;
    expect(() => completeTaskDirect(done, plan.lessons[0].tasks[0])).toThrow(/complete/i);
  });

  it("detects plan completion", () => {
    const plan = planFor(2);
    expect(isPlanComplete(plan, { ...emptyProgress(), completedTaskIds: ["task-0"] })).toBe(false);
    expect(
      isPlanComplete(plan, {
        ...emptyProgress(),
        completedTaskIds: ["task-0", "task-1"],
      }),
    ).toBe(true);
  });

  it("reports done, current, and upcoming lesson status", () => {
    const plan = planFor(3);
    const progress: Progress = { ...emptyProgress(), completedTaskIds: ["task-0"] };
    const current = currentLesson(plan, progress);
    expect(lessonStatus(plan.lessons[0], progress, current?.id ?? null)).toBe("done");
    expect(lessonStatus(plan.lessons[1], progress, current?.id ?? null)).toBe("current");
    expect(lessonStatus(plan.lessons[2], progress, current?.id ?? null)).toBe("upcoming");
  });

  it("lists plan skills in order without duplicates", () => {
    const plan = assembleLearningPlan({
      title: "Two skills",
      profileId: "profile-1",
      sourceProfileUpdatedAt: "2026-12-01T00:00:00.000Z",
      generatedBy: "manual",
      lessons: [
        { ...lesson(0), skill: "HTML" },
        { ...lesson(1), skill: "CSS" },
        { ...lesson(2), skill: "HTML" },
      ],
    });
    expect(planSkills(plan)).toEqual(["HTML", "CSS"]);
  });
});
