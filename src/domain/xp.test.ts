import { describe, expect, it } from "vitest";
import { completeTask, emptyProgress, levelForXp } from "./xp";

describe("xp", () => {
  it("awards base xp plus streak bonus", () => {
    const result = completeTask(emptyProgress(), {
      taskId: "t1",
      date: "2026-12-11",
      difficulty: "medium",
      kind: "project",
    });
    expect(result.xpEarned).toBe(160);
    expect(result.progress.xp).toBe(160);
    expect(result.progress.streakDays).toBe(1);
    expect(result.progress.completedTaskIds).toEqual(["t1"]);
  });

  it("continues a streak on the next day", () => {
    const result = completeTask(
      { ...emptyProgress(), streakDays: 3, lastCompletedDate: "2026-12-10" },
      { taskId: "t2", date: "2026-12-11", difficulty: "easy", kind: "quick" },
    );
    expect(result.progress.streakDays).toBe(4);
    expect(result.xpEarned).toBe(90);
  });

  it("is idempotent for the same task", () => {
    const first = completeTask(emptyProgress(), {
      taskId: "t1",
      date: "2026-12-11",
      difficulty: "easy",
      kind: "quick",
    });
    const second = completeTask(first.progress, {
      taskId: "t1",
      date: "2026-12-11",
      difficulty: "easy",
      kind: "quick",
    });
    expect(second.xpEarned).toBe(0);
    expect(second.progress).toBe(first.progress);
  });

  it("computes level from cumulative xp", () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(499)).toBe(1);
    expect(levelForXp(500)).toBe(2);
    expect(levelForXp(1250)).toBe(3);
  });

  it("keeps every completed task id", () => {
    const base = {
      xp: 0,
      level: 1,
      streakDays: 1,
      lastCompletedDate: "2026-12-10" as string | null,
      completedTaskIds: ["p1", "p2"],
    };
    const result = completeTask(base, {
      taskId: "p3",
      date: "2026-12-11",
      difficulty: "medium",
      kind: "project",
    });
    expect(result.progress.completedTaskIds).toEqual(["p1", "p2", "p3"]);
  });
});
