import { describe, expect, it } from "vitest";
import { parseManualPlan } from "./generate";
import { buildManualPlanPrompt } from "./prompts";
import { learnerProfileSchema } from "../domain/schemas";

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

function manualPlan(days: number, optionsPerDay: number) {
  const plan = outline(days, optionsPerDay);
  const tasks = plan.days.flatMap((day) =>
    day.options.map((option, optionIndex) =>
      task(
        day.date,
        option.kind as "quick" | "project" | "exam",
        `${day.date} option ${optionIndex + 1}`,
      ),
    ),
  );
  return {
    title: "Manual plan",
    days: plan.days.map((day) => ({
      date: day.date,
      tasks: tasks.filter((item) => item.date === day.date),
    })),
  };
}

describe("manual plan prompt", () => {
  it("maps the new survey fields into the prompt", () => {
    const profile = learnerProfileSchema.parse({
      id: "p1",
      createdAt: "2026-12-01T00:00:00.000Z",
      displayName: "Alex",
      desiredOutcome: "Speak at work",
      targetSkills: ["Spanish"],
      skillLevels: [{ name: "Spanish", level: "Beginner", focus: "Order food" }],
      specificFocus: "Order food",
      motivation: "Trip next month",
      constraints: "No paid tools",
      preferredFormats: ["video", "article"],
      anythingElse: "Short sessions",
      dailyMinutes: 30,
    });
    const content = buildManualPlanPrompt({
      profile,
      startDate: "2026-12-11",
      days: 2,
      optionsPerDay: 1,
    })
      .map((message) => message.content)
      .join("\n");
    expect(content).toContain(
      "Skills to improve (current level): Spanish (Beginner) — focus: Order food",
    );
    expect(content).not.toContain("Specific focus: Order food");
    expect(content).toContain("Anything else: Short sessions");
    expect(content).not.toContain("Preferred learning pace");
    expect(content).toContain("every task must include at least one activity in EACH preferred format");
  });
});

describe("manual plan parsing", () => {
  it("parses a manual plan from a fenced json reply", () => {
    const parsed = parseManualPlan(
      "```json\n" + JSON.stringify(manualPlan(3, 1)) + "\n```",
      { startDate: "2026-12-11", days: 3, optionsPerDay: 1 },
    );
    expect(parsed.title).toBe("Manual plan");
    expect(parsed.tasks).toHaveLength(3);
    expect(parsed.tasks[0].id).toEqual(expect.any(String));
  });

  it("parses a manual plan from an unfenced reply", () => {
    const parsed = parseManualPlan(JSON.stringify(manualPlan(2, 2)), {
      startDate: "2026-12-11",
      days: 2,
      optionsPerDay: 2,
    });
    expect(parsed.tasks).toHaveLength(4);
  });

  it("rejects a manual plan with the wrong number of days", () => {
    expect(() =>
      parseManualPlan(JSON.stringify(manualPlan(2, 1)), {
        startDate: "2026-12-11",
        days: 3,
        optionsPerDay: 1,
      }),
    ).toThrow(/exactly/i);
  });

  it("rejects a manual plan with the wrong dates", () => {
    const plan = manualPlan(3, 1);
    plan.days[0].date = "2026-12-30";
    expect(() =>
      parseManualPlan(JSON.stringify(plan), {
        startDate: "2026-12-11",
        days: 3,
        optionsPerDay: 1,
      }),
    ).toThrow(/Expected date/);
  });

  it("rejects a manual plan with the wrong number of options", () => {
    expect(() =>
      parseManualPlan(JSON.stringify(manualPlan(2, 1)), {
        startDate: "2026-12-11",
        days: 2,
        optionsPerDay: 2,
      }),
    ).toThrow();
  });
});
