import { describe, expect, it } from "vitest";
import type { AiProvider } from "./types";
import type { DailyTask } from "../domain/schemas";
import { evaluateTask, parseEvaluationResponse } from "./evaluate";

const task: DailyTask = {
  id: "t1",
  date: "2026-12-11",
  difficulty: "medium",
  title: "Build a page",
  objectives: ["Ship it"],
  steps: ["Write HTML", "Style it"],
  resources: [],
  estMinutes: 120,
  deadlineISO: "2026-12-11T19:00:00.000Z",
  kind: "project",
  spec: {
    brief: "One page",
    deliverables: ["index.html"],
    requirements: ["Has a heading"],
    rubric: ["Heading present"],
  },
  status: "todo",
};

const verdict = {
  verdict: "pass",
  score: 90,
  feedback: "Heading exists.",
  metRequirements: ["Has a heading"],
  gaps: [],
};

function provider(responses: string[]): AiProvider {
  let index = 0;
  return {
    async complete() {
      return responses[Math.min(index++, responses.length - 1)];
    },
  };
}

describe("evaluation", () => {
  it("materializes a passing verdict", async () => {
    const result = await evaluateTask(provider([JSON.stringify(verdict)]), task, "made it", "test");
    expect(result.verdict).toBe("pass");
    expect(result.provider).toBe("test");
    expect(result.rawResponse).toContain("Heading exists");
  });

  it("repairs malformed JSON once", async () => {
    const result = await evaluateTask(
      provider(["not json", JSON.stringify(verdict)]),
      task,
      "made it",
    );
    expect(result.verdict).toBe("pass");
  });

  it("parses fenced verdicts", () => {
    expect(parseEvaluationResponse("```json\n" + JSON.stringify(verdict) + "\n```").score).toBe(90);
  });
});
