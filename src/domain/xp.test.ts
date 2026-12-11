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
    expect(result.progress.badges).toContain("first-pass");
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

  it("awards exam ace at 90 or above", () => {
    const result = completeTask(emptyProgress(), {
      taskId: "exam",
      date: "2026-12-11",
      difficulty: "hard",
      kind: "exam",
      score: 90,
    });
    expect(result.progress.badges).toContain("exam-ace");
    expect(result.progress.badges).toContain("first-hard");
  });

  it("stores task details and counts only projects for the project badge", () => {
    const base = {
      xp: 0,
      level: 1,
      streakDays: 0,
      lastCompletedDate: "2026-12-10" as string | null,
      badges: [] as string[],
      history: Array.from({ length: 9 }, (_, index) => ({
        taskId: `p${index}`,
        date: "2026-12-10",
        xpEarned: 150,
        kind: "project" as const,
      })),
    };
    const quick = completeTask(base, {
      taskId: "quick",
      date: "2026-12-11",
      difficulty: "easy",
      kind: "quick",
      title: "Quick drill",
    });
    expect(quick.progress.badges).not.toContain("ten-projects");
    expect(quick.progress.history.at(-1)?.title).toBe("Quick drill");

    const project = completeTask(base, {
      taskId: "project",
      date: "2026-12-11",
      difficulty: "medium",
      kind: "project",
      title: "Portfolio piece",
    });
    expect(project.progress.badges).toContain("ten-projects");
    expect(project.progress.history.at(-1)?.title).toBe("Portfolio piece");
  });
});
