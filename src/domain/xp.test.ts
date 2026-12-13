import { describe, expect, it } from "vitest";
import { completeTask, emptyProgress, levelForXp } from "./xp";

describe("xp", () => {
  it("awards base xp without a streak bonus", () => {
    const result = completeTask(emptyProgress(), {
      taskId: "t1",
      difficulty: "medium",
      kind: "project",
    });
    expect(result.xpEarned).toBe(150);
    expect(result.progress.xp).toBe(150);
    expect(result.progress.completedTaskIds).toEqual(["t1"]);
  });

  it("gives no bonus for a second lesson on the same day", () => {
    const first = completeTask(emptyProgress(), {
      taskId: "t1",
      difficulty: "easy",
      kind: "quick",
    });
    const second = completeTask(first.progress, {
      taskId: "t2",
      difficulty: "easy",
      kind: "quick",
    });
    expect(second.xpEarned).toBe(50);
    expect(second.progress.xp).toBe(100);
  });

  it("is idempotent for the same task", () => {
    const first = completeTask(emptyProgress(), {
      taskId: "t1",
      difficulty: "easy",
      kind: "quick",
    });
    const second = completeTask(first.progress, {
      taskId: "t1",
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
    const base = { xp: 0, level: 1, completedTaskIds: ["p1", "p2"] };
    const result = completeTask(base, {
      taskId: "p3",
      difficulty: "medium",
      kind: "project",
    });
    expect(result.progress.completedTaskIds).toEqual(["p1", "p2", "p3"]);
  });
});
