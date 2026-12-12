import { describe, expect, it } from "vitest";
import type { LearnerProfile } from "../domain/schemas";
import type { AiProvider, ChatMessage } from "./types";
import {
  generateLearningPlan,
  parseFullPlan,
  parseManualPlanChunk,
  parsePlanOutline,
} from "./generate";

const profile: LearnerProfile = {
  id: "profile-1",
  displayName: "Alex",
  goals: ["Build a site"],
  interests: ["Web"],
  currentLevel: "beginner",
  dailyMinutes: 60,
  targetSkills: ["HTML"],
  existingSkills: [],
  desiredOutcome: "",
  pastAttempts: "",
  pace: "",
  scheduleNote: "",
  preferredFormats: ["project"],
  constraints: "",
  motivation: "",
  surveyResponses: [],
  agentBrief: "Build a small website.",
  onboardingCompletedAt: "2026-12-11T00:00:00.000Z",
  createdAt: "2026-12-11T00:00:00.000Z",
  updatedAt: "2026-12-11T00:00:00.000Z",
};

function outline(days: number, optionsPerDay = 1, startDate = "2026-12-11") {
  return {
    title: "Web basics",
    days: Array.from({ length: days }, (_, index) => {
      const date = new Date(`${startDate}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() + index);
      return {
        index,
        date: date.toISOString().slice(0, 10),
        options: Array.from({ length: optionsPerDay }, (_, option) => ({
          focus: `Focus ${index + 1}.${option + 1}`,
          kind: (index + option) % 3 === 0 ? "quick" : (index + option) % 3 === 1 ? "project" : "exam",
          difficulty: index < 2 ? "easy" : index < 4 ? "medium" : "hard",
        })),
      };
    }),
  };
}

function task(date: string, kind: "quick" | "project" | "exam" = "quick", title = `Task ${date}`) {
  return {
    date,
    difficulty: "easy",
    title,
    objectives: ["Learn one thing"],
    steps: ["Read", "Practice"],
    resources: [],
    estMinutes: 45,
    kind,
    spec:
      kind === "quick"
        ? { summary: "Short", checklist: ["Do it"] }
        : kind === "project"
          ? { brief: "Build it", deliverables: ["File"], requirements: ["Works"], rubric: ["Works"] }
          : {
              topic: "Basics",
              passScore: 70,
              questions: [{ id: "q1", kind: "short", prompt: "Explain", answerKey: "Because" }],
            },
  };
}

function provider(responses: string[]): AiProvider & { calls: number } {
  let index = 0;
  const result = {
    calls: 0,
    async complete(_messages: ChatMessage[]) {
      result.calls += 1;
      return responses[Math.min(index++, responses.length - 1)];
    },
  };
  return result;
}

function batchFor(
  days: number,
  optionsPerDay = 1,
  overrides: { date?: string; kind?: "quick" | "project" | "exam" } = {},
) {
  const plan = outline(days, optionsPerDay);
  const tasks = plan.days.flatMap((day, dayIndex) =>
    day.options.map((option, optionIndex) =>
      task(
        dayIndex === 0 && optionIndex === 0 && overrides.date ? overrides.date : day.date,
        dayIndex === 0 && optionIndex === 0 && overrides.kind
          ? overrides.kind
          : (option.kind as "quick" | "project" | "exam"),
        `${day.date} option ${optionIndex + 1}`,
      ),
    ),
  );
  return { tasks };
}

function manualChunk(
  days: number,
  optionsPerDay: number,
  chunkDays: number,
  fromDayIndex = 0,
  complete = false,
) {
  const plan = outline(days, optionsPerDay);
  const tasks = batchFor(days, optionsPerDay).tasks;
  return {
    title: "Manual chunk",
    complete,
    days: plan.days.slice(fromDayIndex, fromDayIndex + chunkDays).map((day) => ({
      date: day.date,
      tasks: tasks.filter((item) => item.date === day.date),
    })),
  };
}

describe("plan generation", () => {
  it("generates an outline and batches into a validated plan", async () => {
    const fake = provider([JSON.stringify(outline(3)), JSON.stringify(batchFor(3))]);
    const plan = await generateLearningPlan(
      fake,
      { profile, startDate: "2026-12-11", days: 3, generatedBy: "cli" },
    );
    expect(plan.days).toHaveLength(3);
    expect(plan.generatedBy).toBe("cli");
    expect(plan.days[0].tasks[0].kind).toBe("quick");
    expect(plan.days[1].tasks[0].kind).toBe("project");
    expect(fake.calls).toBe(2);
  });

  it("generates several options per day", async () => {
    const fake = provider([
      JSON.stringify(outline(2, 3)),
      JSON.stringify(batchFor(2, 3)),
    ]);
    const plan = await generateLearningPlan(
      fake,
      { profile, startDate: "2026-12-11", days: 2, optionsPerDay: 3 },
    );
    expect(plan.days).toHaveLength(2);
    expect(plan.days[0].tasks).toHaveLength(3);
    expect(plan.days[1].tasks).toHaveLength(3);
  });

  it("splits batches by the task budget", async () => {
    const plan = outline(8, 3);
    const first = { tasks: batchFor(8, 3).tasks.slice(0, 21) };
    const second = { tasks: batchFor(8, 3).tasks.slice(21) };
    const fake = provider([
      JSON.stringify(plan),
      JSON.stringify(first),
      JSON.stringify(second),
    ]);
    const result = await generateLearningPlan(
      fake,
      { profile, startDate: "2026-12-11", days: 8, optionsPerDay: 3 },
    );
    expect(result.days).toHaveLength(8);
    expect(fake.calls).toBe(3);
  });

  it("repairs invalid batch JSON once", async () => {
    const fake = provider([
      JSON.stringify(outline(2)),
      "not json",
      JSON.stringify(batchFor(2)),
    ]);
    const plan = await generateLearningPlan(
      fake,
      { profile, startDate: "2026-12-11", days: 2 },
    );
    expect(plan.days).toHaveLength(2);
  });

  it("repairs a date mismatch against the outline", async () => {
    const fake = provider([
      JSON.stringify(outline(2)),
      JSON.stringify(batchFor(2, 1, { date: "2026-12-30" })),
      JSON.stringify(batchFor(2)),
    ]);
    const plan = await generateLearningPlan(
      fake,
      { profile, startDate: "2026-12-11", days: 2 },
    );
    expect(plan.days[0].tasks[0].date).toBe("2026-12-11");
  });

  it("repairs a kind mismatch against the outline", async () => {
    const fake = provider([
      JSON.stringify(outline(2)),
      JSON.stringify(batchFor(2, 1, { kind: "exam" })),
      JSON.stringify(batchFor(2)),
    ]);
    const plan = await generateLearningPlan(
      fake,
      { profile, startDate: "2026-12-11", days: 2 },
    );
    expect(plan.days[0].tasks[0].kind).toBe("quick");
  });

  it("rejects an outline with the wrong number of days", () => {
    expect(() => parsePlanOutline(JSON.stringify(outline(2)), "2026-12-11", 3)).toThrow(/exactly/i);
  });

  it("rejects an outline with the wrong number of options", () => {
    expect(() =>
      parsePlanOutline(JSON.stringify(outline(2, 1)), "2026-12-11", 2, 3),
    ).toThrow();
  });

  it("parses a full manual plan and assigns stable ids", () => {
    const plan = parseFullPlan(
      JSON.stringify({ title: "Manual plan", tasks: batchFor(2).tasks }),
      { profile, startDate: "2026-12-11", days: 2 },
    );
    expect(plan.days.flatMap((day) => day.tasks.map((task) => task.id))).toEqual([
      expect.any(String),
      expect.any(String),
    ]);
    expect(plan.days[0].tasks[0].id).not.toBe(plan.days[1].tasks[0].id);
  });

  it("parses a full manual plan with options", () => {
    const plan = parseFullPlan(
      JSON.stringify({ title: "Manual plan", tasks: batchFor(2, 2).tasks }),
      { profile, startDate: "2026-12-11", days: 2, optionsPerDay: 2 },
    );
    expect(plan.days[0].tasks).toHaveLength(2);
    expect(plan.days[1].tasks).toHaveLength(2);
  });

  it("parses a complete manual chunk", () => {
    const parsed = parseManualPlanChunk(JSON.stringify(manualChunk(3, 1, 3, 0, true)), {
      startDate: "2026-12-11",
      fromDayIndex: 0,
      chunkDays: 3,
      daysTotal: 3,
      optionsPerDay: 1,
    });
    expect(parsed.daysReceived).toBe(3);
    expect(parsed.complete).toBe(true);
    expect(parsed.tasks).toHaveLength(3);
  });

  it("parses a partial manual chunk and computes continuation", () => {
    const parsed = parseManualPlanChunk(JSON.stringify(manualChunk(5, 1, 3)), {
      startDate: "2026-12-11",
      fromDayIndex: 0,
      chunkDays: 3,
      daysTotal: 5,
      optionsPerDay: 1,
    });
    expect(parsed.daysReceived).toBe(3);
    expect(parsed.complete).toBe(false);
    expect(parsed.tasks).toHaveLength(3);
  });

  it("rejects a manual chunk with the wrong dates", () => {
    const chunk = manualChunk(3, 1, 3);
    chunk.days[0].date = "2026-12-30";
    expect(() =>
      parseManualPlanChunk(JSON.stringify(chunk), {
        startDate: "2026-12-11",
        fromDayIndex: 0,
        chunkDays: 3,
        daysTotal: 3,
        optionsPerDay: 1,
      }),
    ).toThrow(/Expected date/);
  });

  it("rejects a manual chunk with the wrong task count", () => {
    const chunk = manualChunk(2, 1, 2);
    expect(() =>
      parseManualPlanChunk(JSON.stringify(chunk), {
        startDate: "2026-12-11",
        fromDayIndex: 0,
        chunkDays: 2,
        daysTotal: 2,
        optionsPerDay: 2,
      }),
    ).toThrow();
  });
});
