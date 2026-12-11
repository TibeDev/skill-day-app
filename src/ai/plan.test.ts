import { describe, expect, it } from "vitest";
import type { LearnerProfile } from "../domain/schemas";
import type { AiProvider, ChatMessage } from "./types";
import {
  generateLearningPlan,
  parseFullPlan,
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
  preferredFormats: ["project"],
  constraints: "",
  motivation: "",
  surveyResponses: [],
  agentBrief: "Build a small website.",
  onboardingCompletedAt: "2026-12-11T00:00:00.000Z",
  createdAt: "2026-12-11T00:00:00.000Z",
  updatedAt: "2026-12-11T00:00:00.000Z",
};

function outline(days: number, startDate = "2026-12-11") {
  return {
    title: "Web basics",
    days: Array.from({ length: days }, (_, index) => {
      const date = new Date(`${startDate}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() + index);
      return {
        index,
        date: date.toISOString().slice(0, 10),
        focus: `Focus ${index + 1}`,
        kind: index % 3 === 0 ? "quick" : index % 3 === 1 ? "project" : "exam",
        difficulty: index < 2 ? "easy" : index < 4 ? "medium" : "hard",
      };
    }),
  };
}

function task(date: string, kind: "quick" | "project" | "exam" = "quick") {
  return {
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

function batchFor(days: number, overrides: { date?: string; kind?: "quick" | "project" | "exam" } = {}) {
  const plan = outline(days);
  return {
    tasks: plan.days.map((day, index) =>
      task(
        index === 0 && overrides.date ? overrides.date : day.date,
        index === 0 && overrides.kind ? overrides.kind : (day.kind as "quick" | "project" | "exam"),
      ),
    ),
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
    expect(plan.days[0].task.kind).toBe("quick");
    expect(plan.days[1].task.kind).toBe("project");
    expect(fake.calls).toBe(2);
  });

  it("splits longer plans into batches of seven", async () => {
    const plan = outline(8);
    const first = { tasks: batchFor(8).tasks.slice(0, 7) };
    const second = { tasks: batchFor(8).tasks.slice(7) };
    const fake = provider([
      JSON.stringify(plan),
      JSON.stringify(first),
      JSON.stringify(second),
    ]);
    const result = await generateLearningPlan(
      fake,
      { profile, startDate: "2026-12-11", days: 8 },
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
      JSON.stringify(batchFor(2, { date: "2026-12-30" })),
      JSON.stringify(batchFor(2)),
    ]);
    const plan = await generateLearningPlan(
      fake,
      { profile, startDate: "2026-12-11", days: 2 },
    );
    expect(plan.days[0].task.date).toBe("2026-12-11");
  });

  it("repairs a kind mismatch against the outline", async () => {
    const fake = provider([
      JSON.stringify(outline(2)),
      JSON.stringify(batchFor(2, { kind: "exam" })),
      JSON.stringify(batchFor(2)),
    ]);
    const plan = await generateLearningPlan(
      fake,
      { profile, startDate: "2026-12-11", days: 2 },
    );
    expect(plan.days[0].task.kind).toBe("quick");
  });

  it("rejects an outline with the wrong number of days", () => {
    expect(() => parsePlanOutline(JSON.stringify(outline(2)), "2026-12-11", 3)).toThrow(/exactly/i);
  });

  it("parses a full manual plan and assigns stable ids", () => {
    const plan = parseFullPlan(
      JSON.stringify({ title: "Manual plan", tasks: batchFor(2).tasks }),
      { profile, startDate: "2026-12-11", days: 2 },
    );
    expect(plan.days.map((day) => day.task.id)).toEqual([
      expect.any(String),
      expect.any(String),
    ]);
    expect(plan.days[0].task.id).not.toBe(plan.days[1].task.id);
  });
});
