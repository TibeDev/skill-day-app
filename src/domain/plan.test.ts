import { describe, expect, it } from "vitest";
import type {
  DailyTask,
  LearnerProfile,
  LearningPlan,
  PlannedTask,
  Progress,
} from "./schemas";
import {
  activeBlockingTask,
  assembleLearningPlan,
  completeTaskDirect,
  chosenTaskForDay,
  isPlanComplete,
  materializeTask,
  parseLearningPlan,
  planDates,
  planDayStatus,
  validateLearningPlan,
} from "./plan";
import { emptyProgress } from "./xp";
import { deadlineFor } from "./deadline";

const profile: LearnerProfile = {
  id: "profile-1",
  displayName: "Alex",
  goals: ["Build a site"],
  interests: ["Web"],
  currentLevel: "beginner",
  dailyMinutes: 60,
  targetSkills: ["HTML"],
  existingSkills: [],
  skillLevels: [{ name: "HTML", level: "Beginner", focus: "" }],
  desiredOutcome: "",
  specificFocus: "",
  pastAttempts: "",
  pace: "",
  scheduleNote: "",
  preferredFormats: ["project"],
  constraints: "",
  motivation: "",
  anythingElse: "",
  surveyResponses: [],
  agentBrief: "Build a small website.",
  onboardingCompletedAt: "2026-12-11T00:00:00.000Z",
  createdAt: "2026-12-11T00:00:00.000Z",
  updatedAt: "2026-12-11T00:00:00.000Z",
};

function task(date: string, id = `task-${date}`, kind: PlannedTask["kind"] = "quick"): PlannedTask {
  return {
    id,
    date,
    difficulty: "easy",
    title: `Task ${date}`,
    objectives: ["Learn one thing"],
    steps: ["Read", "Practice"],
    resources: [],
    estMinutes: 45,
    kind,
    spec:
      kind === "quick"
        ? { summary: "Short", checklist: ["Do it"] }
        : kind === "project"
          ? {
              brief: "Build it",
              deliverables: ["A file"],
              requirements: ["It works"],
              rubric: ["Works"],
            }
          : {
              topic: "Basics",
              passScore: 70,
              questions: [{ id: "q1", kind: "short", prompt: "Explain it", answerKey: "Because" }],
            },
  };
}

function planFor(days = 2): LearningPlan {
  const dates = planDates("2026-12-11", days);
  return assembleLearningPlan({
    title: "Test plan",
    startDate: "2026-12-11",
    profileId: profile.id,
    sourceProfileUpdatedAt: profile.createdAt,
    generatedBy: "manual",
    days: dates.map((date) => ({ date, tasks: [task(date)] })),
  });
}

function daily(task: PlannedTask, status: DailyTask["status"] = "todo"): DailyTask {
  return {
    ...task,
    deadlineISO: `${task.date}T19:00:00.000Z`,
    status,
  };
}

describe("plan dates", () => {
  it("builds consecutive local dates across a month boundary", () => {
    expect(planDates("2026-12-30", 4)).toEqual([
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
  });

  it("accepts a valid plan", () => {
    const plan = planFor(3);
    expect(validateLearningPlan(plan)).toEqual([]);
    expect(parseLearningPlan(plan).days).toHaveLength(3);
  });

  it("rejects non-consecutive dates", () => {
    const plan = planFor(2);
    const broken = {
      ...plan,
      days: [
        plan.days[0],
        {
          ...plan.days[1],
          date: "2026-12-20",
          tasks: [{ ...plan.days[1].tasks[0], date: "2026-12-20" }],
        },
      ],
    };
    expect(validateLearningPlan(broken).length).toBeGreaterThan(0);
    expect(() => parseLearningPlan(broken)).toThrow(/non-consecutive/i);
  });

  it("rejects duplicate task ids", () => {
    const plan = planFor(2);
    const broken = {
      ...plan,
      days: [
        plan.days[0],
        { ...plan.days[1], tasks: [{ ...plan.days[1].tasks[0], id: plan.days[0].tasks[0].id }] },
      ],
    };
    expect(validateLearningPlan(broken).join(" ")).toMatch(/Duplicate/i);
  });

  it("parses a legacy single-task day", () => {
    const plan = planFor(2);
    const legacy = {
      ...plan,
      days: plan.days.map((day) => ({
        date: day.date,
        index: day.index,
        task: day.tasks[0],
      })),
    };
    const parsed = parseLearningPlan(legacy);
    expect(parsed.days[0].tasks).toHaveLength(1);
    expect(parsed.days[0].tasks[0].id).toBe(plan.days[0].tasks[0].id);
  });

  it("rejects an option whose date does not match its day", () => {
    const plan = planFor(1);
    const broken = {
      ...plan,
      days: [
        {
          ...plan.days[0],
          tasks: [{ ...plan.days[0].tasks[0], date: "2026-12-12" }],
        },
      ],
    };
    expect(validateLearningPlan(broken).join(" ")).toMatch(/option date/i);
  });

  it("requires a choice when a day has several options", () => {
    const dates = planDates("2026-12-11", 1);
    const plan = assembleLearningPlan({
      title: "Choice plan",
      startDate: "2026-12-11",
      profileId: profile.id,
      sourceProfileUpdatedAt: profile.createdAt,
      generatedBy: "manual",
      days: [
        {
          date: dates[0],
          tasks: [task(dates[0], "a"), task(dates[0], "b")],
        },
      ],
    });
    const day = plan.days[0];
    expect(chosenTaskForDay(day)).toBeNull();
    expect(chosenTaskForDay(day, "b")?.id).toBe("b");
    expect(activeBlockingTask(plan, emptyProgress(), "19:00", "2026-12-11")).toBeNull();
    expect(
      activeBlockingTask(plan, emptyProgress(), "19:00", "2026-12-11", "b")?.id,
    ).toBe("b");
  });
});

describe("materialization and status", () => {
  it("adds deadline and derives passed status from progress", () => {
    const plan = planFor(1);
    const task = materializeTask(plan.days[0].tasks[0], emptyProgress(), "19:00");
    expect(task.deadlineISO).toBe(deadlineFor("2026-12-11", "19:00"));
    expect(task.status).toBe("todo");

    const done = completeTaskDirect(
      emptyProgress(),
      daily(plan.days[0].tasks[0]),
    ).progress;
    expect(materializeTask(plan.days[0].tasks[0], done, "19:00").status).toBe("passed");
  });

  it("does not block when there is no task for today", () => {
    const plan = planFor(2);
    expect(activeBlockingTask(plan, emptyProgress(), "19:00", "2026-12-10")).toBeNull();
    expect(activeBlockingTask(plan, emptyProgress(), "19:00", "2026-12-20")).toBeNull();
    expect(activeBlockingTask(plan, emptyProgress(), "19:00", "2026-12-11")).not.toBeNull();
  });

  it("stops blocking once the task is complete", () => {
    const plan = planFor(1);
    const done = completeTaskDirect(emptyProgress(), daily(plan.days[0].tasks[0])).progress;
    expect(activeBlockingTask(plan, done, "19:00", "2026-12-11")).toBeNull();
  });

  it("marks missed days without turning them into today", () => {
    const plan = planFor(3);
    const progress: Progress = emptyProgress();
    expect(planDayStatus(plan.days[0], progress, "2026-12-12")).toBe("missed");
    expect(planDayStatus(plan.days[1], progress, "2026-12-12")).toBe("today");
    expect(planDayStatus(plan.days[2], progress, "2026-12-12")).toBe("upcoming");
  });

  it("detects a complete plan from the chosen task of every day", () => {
    const days = planDates("2026-12-11", 2);
    const first = task(days[0], "first");
    const second = task(days[1], "second");
    const built = assembleLearningPlan({
      title: "Complete plan",
      startDate: days[0],
      profileId: profile.id,
      sourceProfileUpdatedAt: profile.createdAt,
      generatedBy: "manual",
      days: [
        { date: days[0], tasks: [first] },
        { date: days[1], tasks: [second] },
      ],
    });
    const progress = { ...emptyProgress(), completedTaskIds: ["first"] };
    expect(isPlanComplete(built, progress)).toBe(false);
    expect(isPlanComplete(built, { ...progress, completedTaskIds: ["first", "second"] })).toBe(true);
  });
});

describe("completion gates", () => {
  it("completes quick tasks on the phone", () => {
    const result = completeTaskDirect(emptyProgress(), daily(task("2026-12-11")));
    expect(result.progress.completedTaskIds).toEqual(["task-2026-12-11"]);
  });

  it("completes a project directly on the phone", () => {
    const project = daily(task("2026-12-11", "project-1", "project"));
    const result = completeTaskDirect(emptyProgress(), project);
    expect(result.progress.completedTaskIds).toContain("project-1");
    expect(result.progress.xp).toBeGreaterThan(0);
  });

  it("rejects direct completion when the task is already passed", () => {
    const project = daily(task("2026-12-11", "project-1", "project"), "passed");
    expect(() => completeTaskDirect(emptyProgress(), project)).toThrow(/complete/i);
  });
});
