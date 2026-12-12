import { describe, expect, it } from "vitest";
import { shouldBlock } from "./deadline";
import type { BlockConfig, DailyTask } from "./schemas";

const config: BlockConfig = {
  enabled: true,
  deadlineTime: "19:00",
  screenTimeLimitMinutes: 120,
  blockedPackages: ["com.instagram.android"],
};

const task = {
  id: "t1",
  date: "2026-12-11",
  difficulty: "easy",
  title: "Test",
  objectives: ["a"],
  steps: ["b"],
  resources: [],
  estMinutes: 30,
  deadlineISO: "2026-12-11T19:00:00.000Z",
  kind: "quick",
  spec: { summary: "s", checklist: ["c"] },
  status: "todo",
} as DailyTask;

describe("deadline", () => {
  it("blocks only after the deadline", () => {
    expect(shouldBlock(task, config, new Date("2026-12-11T18:59:00Z"))).toBe(false);
    expect(shouldBlock(task, config, new Date("2026-12-11T19:00:00Z"))).toBe(true);
  });

  it("does not block a passed task or when disabled", () => {
    expect(
      shouldBlock({ ...task, status: "passed" }, config, new Date("2026-12-11T21:00:00Z")),
    ).toBe(false);
    expect(
      shouldBlock(task, { ...config, enabled: false }, new Date("2026-12-11T21:00:00Z")),
    ).toBe(false);
  });
});
